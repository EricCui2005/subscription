// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

/// @title SubscriptionsHub - On-chain recurring subscription payments
/// @notice Pull-based recurring payment model (ERC-948 style) using ERC20 tokens
/// @dev Subscribers approve token once, worker calls chargeMany periodically
contract SubscriptionsHub is ReentrancyGuard, Pausable {
    using SafeERC20 for IERC20;

    // ============ Structs ============

    struct Plan {
        address provider;
        address token;
        uint96 price;
        uint32 period;
        string metadataURI;
        bool active;
    }

    struct Subscription {
        uint256 planId;
        address subscriber;
        uint64 nextChargeTime;
        bool active;
    }

    // ============ State Variables ============

    Plan[] public plans;
    Subscription[] public subscriptions;

    /// planId => subscriptionId[]
    mapping(uint256 => uint256[]) public planToSubscriptions;
    /// subscriber => subscriptionId[]
    mapping(address => uint256[]) public subscriberToSubs;

    uint256 public feeBps;
    address public feeCollector;
    address public owner;

    // ============ Constants ============

    uint256 public constant MAX_FEE_BPS = 1000; // 10% cap
    uint256 public constant BPS_DENOMINATOR = 10000;

    // ============ Events ============

    event PlanCreated(
        uint256 indexed planId,
        address indexed provider,
        address token,
        uint96 price,
        uint32 period
    );

    event PlanUpdated(uint256 indexed planId, bool active, string metadataURI);

    event Subscribed(
        uint256 indexed subId,
        uint256 indexed planId,
        address indexed subscriber
    );

    event SubscriptionCancelled(uint256 indexed subId, address indexed subscriber);

    event SubscriptionCharged(
        uint256 indexed subId,
        uint256 indexed planId,
        uint256 amount,
        uint256 fee
    );

    event FeeUpdated(uint256 oldFeeBps, uint256 newFeeBps);

    event FeeCollectorUpdated(address oldCollector, address newCollector);

    event OwnershipTransferred(
        address indexed previousOwner,
        address indexed newOwner
    );

    event ChargeFailed(uint256 indexed subId, uint256 indexed planId);

    // ============ Errors ============

    error Unauthorized();
    error ZeroAddress();
    error InvalidPlan();
    error PlanNotActive();
    error AlreadySubscribed();
    error NotSubscriber();
    error SubscriptionNotActive();
    error NotDue();
    error FeeExceedsMax();

    // ============ Modifiers ============

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }

    // ============ Constructor ============

    /// @param _feeBps Initial fee in basis points (e.g., 200 = 2%)
    /// @param _feeCollector Address to receive protocol fees
    constructor(uint256 _feeBps, address _feeCollector) {
        if (_feeBps > MAX_FEE_BPS) revert FeeExceedsMax();
        if (_feeCollector == address(0)) revert ZeroAddress();

        owner = msg.sender;
        feeBps = _feeBps;
        feeCollector = _feeCollector;
    }

    // ============ Plan Functions ============

    /// @notice Create a new subscription plan
    /// @param token ERC20 token address for payments
    /// @param price Price per period (in token smallest unit)
    /// @param period Billing period in seconds
    /// @param metadataURI URI for plan metadata (name, description, etc.)
    function createPlan(
        address token,
        uint96 price,
        uint32 period,
        string calldata metadataURI
    ) external returns (uint256 planId) {
        if (token == address(0)) revert ZeroAddress();
        if (price == 0 || period == 0) revert InvalidPlan();

        planId = plans.length;
        plans.push(Plan({
            provider: msg.sender,
            token: token,
            price: price,
            period: period,
            metadataURI: metadataURI,
            active: true
        }));

        emit PlanCreated(planId, msg.sender, token, price, period);
    }

    /// @notice Update plan status and metadata
    /// @param planId The plan to update
    /// @param active Whether the plan accepts new subscribers
    /// @param metadataURI New metadata URI
    function updatePlan(
        uint256 planId,
        bool active,
        string calldata metadataURI
    ) external {
        if (planId >= plans.length) revert InvalidPlan();
        Plan storage plan = plans[planId];
        if (msg.sender != plan.provider) revert Unauthorized();

        plan.active = active;
        plan.metadataURI = metadataURI;

        emit PlanUpdated(planId, active, metadataURI);
    }

    // ============ Subscription Functions ============

    /// @notice Subscribe to a plan. Pulls first charge immediately.
    /// @param planId The plan to subscribe to
    function subscribe(uint256 planId) external nonReentrant whenNotPaused returns (uint256 subId) {
        if (planId >= plans.length) revert InvalidPlan();
        Plan storage plan = plans[planId];
        if (!plan.active) revert PlanNotActive();

        // Check for duplicate active subscription
        uint256[] storage subs = subscriberToSubs[msg.sender];
        for (uint256 i = 0; i < subs.length; i++) {
            Subscription storage existing = subscriptions[subs[i]];
            if (existing.planId == planId && existing.active) {
                revert AlreadySubscribed();
            }
        }

        subId = subscriptions.length;
        subscriptions.push(Subscription({
            planId: planId,
            subscriber: msg.sender,
            nextChargeTime: uint64(block.timestamp + plan.period),
            active: true
        }));

        planToSubscriptions[planId].push(subId);
        subscriberToSubs[msg.sender].push(subId);

        // Pull first charge
        _charge(subId, plan);

        emit Subscribed(subId, planId, msg.sender);
    }

    /// @notice Cancel a subscription
    /// @param subId The subscription to cancel
    function cancelSubscription(uint256 subId) external {
        if (subId >= subscriptions.length) revert SubscriptionNotActive();
        Subscription storage sub = subscriptions[subId];
        if (msg.sender != sub.subscriber) revert NotSubscriber();
        if (!sub.active) revert SubscriptionNotActive();

        sub.active = false;

        emit SubscriptionCancelled(subId, msg.sender);
    }

    /// @notice Charge a single subscription (reverts on failure)
    /// @param subId The subscription to charge
    function chargeSubscription(uint256 subId) external nonReentrant whenNotPaused {
        if (subId >= subscriptions.length) revert SubscriptionNotActive();
        Subscription storage sub = subscriptions[subId];
        if (!sub.active) revert SubscriptionNotActive();
        if (block.timestamp < sub.nextChargeTime) revert NotDue();

        Plan storage plan = plans[sub.planId];
        sub.nextChargeTime = uint64(block.timestamp + plan.period);
        _charge(subId, plan);
    }

    /// @notice Batch charge multiple subscriptions. Silently skips failures.
    /// @param subIds Array of subscription IDs to charge
    function chargeMany(uint256[] calldata subIds) external nonReentrant whenNotPaused {
        for (uint256 i = 0; i < subIds.length; i++) {
            uint256 subId = subIds[i];
            if (subId >= subscriptions.length) continue;

            Subscription storage sub = subscriptions[subId];
            if (!sub.active) continue;
            if (block.timestamp < sub.nextChargeTime) continue;

            Plan storage plan = plans[sub.planId];
            sub.nextChargeTime = uint64(block.timestamp + plan.period);

            // Try charge, skip on failure
            try this.executeCharge(subId, sub.subscriber, plan.token, plan.price, plan.provider) {
                // success
            } catch {
                // Skip — subscriber may have revoked allowance or insufficient balance
                // nextChargeTime stays advanced to prevent retry every pass (gas drain)
                emit ChargeFailed(subId, sub.planId);
            }
        }
    }

    /// @notice External function used by chargeMany to isolate reverts
    /// @dev Only callable by this contract
    function executeCharge(
        uint256 subId,
        address subscriber,
        address token,
        uint96 price,
        address provider
    ) external whenNotPaused {
        if (msg.sender != address(this)) revert Unauthorized();

        uint256 fee = (uint256(price) * feeBps) / BPS_DENOMINATOR;
        uint256 payout = uint256(price) - fee;

        IERC20 erc20 = IERC20(token);
        erc20.safeTransferFrom(subscriber, provider, payout);

        if (fee > 0) {
            erc20.safeTransferFrom(subscriber, feeCollector, fee);
        }

        emit SubscriptionCharged(subId, subscriptions[subId].planId, price, fee);
    }

    // ============ Admin Functions ============

    /// @notice Pause the contract (blocks subscribe, charge, chargeMany)
    function pause() external onlyOwner {
        _pause();
    }

    /// @notice Unpause the contract
    function unpause() external onlyOwner {
        _unpause();
    }

    /// @notice Update the protocol fee
    function setFeeBps(uint256 _feeBps) external onlyOwner {
        if (_feeBps > MAX_FEE_BPS) revert FeeExceedsMax();

        uint256 oldFeeBps = feeBps;
        feeBps = _feeBps;

        emit FeeUpdated(oldFeeBps, _feeBps);
    }

    /// @notice Update the fee collector address
    function setFeeCollector(address _feeCollector) external onlyOwner {
        if (_feeCollector == address(0)) revert ZeroAddress();

        address oldCollector = feeCollector;
        feeCollector = _feeCollector;

        emit FeeCollectorUpdated(oldCollector, _feeCollector);
    }

    /// @notice Transfer contract ownership
    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();

        address oldOwner = owner;
        owner = newOwner;

        emit OwnershipTransferred(oldOwner, newOwner);
    }

    // ============ View Functions ============

    /// @notice Get plan details
    function getPlan(uint256 planId) external view returns (Plan memory) {
        return plans[planId];
    }

    /// @notice Get subscription details
    function getSubscription(uint256 subId) external view returns (Subscription memory) {
        return subscriptions[subId];
    }

    /// @notice Total number of plans
    function planCount() external view returns (uint256) {
        return plans.length;
    }

    /// @notice Total number of subscriptions
    function subscriptionCount() external view returns (uint256) {
        return subscriptions.length;
    }

    /// @notice Get all subscription IDs for a subscriber
    function getSubscriberSubs(address subscriber) external view returns (uint256[] memory) {
        return subscriberToSubs[subscriber];
    }

    /// @notice Get all subscription IDs for a plan
    function getPlanSubscriptions(uint256 planId) external view returns (uint256[] memory) {
        return planToSubscriptions[planId];
    }

    // ============ Internal Functions ============

    function _charge(uint256 subId, Plan storage plan) internal {
        uint256 fee = (uint256(plan.price) * feeBps) / BPS_DENOMINATOR;
        uint256 payout = uint256(plan.price) - fee;

        IERC20 erc20 = IERC20(plan.token);
        erc20.safeTransferFrom(
            subscriptions[subId].subscriber,
            plan.provider,
            payout
        );

        if (fee > 0) {
            erc20.safeTransferFrom(
                subscriptions[subId].subscriber,
                feeCollector,
                fee
            );
        }

        emit SubscriptionCharged(subId, subscriptions[subId].planId, plan.price, fee);
    }
}
