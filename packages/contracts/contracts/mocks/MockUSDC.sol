// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title MockUSDC - Mock USDC token for testing
/// @dev Open mint function, 6 decimals like real USDC
contract MockUSDC is ERC20 {
    constructor() ERC20("USD Coin", "USDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Anyone can mint for testing purposes
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
