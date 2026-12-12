# Security Architecture — PoidhMarketplace

## Core Security Guarantees
1. **Immutable & Permissionless:** No proxy, no `owner`, no admin setters, no `pause()`, and no ability for the deployer or any third party to seize escrowed NFTs or withdraw other users' ETH.
2. **Strict Collection Allowlist:** Supported POIDH NFT addresses are set once in `constructor` and cannot be modified afterwards.
3. **Pull Payments (Mandatory):** All ETH sale proceeds and ERC-2981 royalties accrue in `pendingWithdrawals` and are withdrawn separately via `withdraw()`, never pushed during `buy()`.
4. **Reentrancy Protection & Strict CEI:** All state-mutating functions (`list`, `cancel`, `buy`, `withdraw`) use OpenZeppelin `ReentrancyGuard` (v5.5.0) and follow Checks-Effects-Interactions (state deleted before external calls).
5. **Callback-Free Transfers:** Uses `ERC721.transferFrom` instead of `safeTransferFrom` and omits `onERC721Received`, preventing ERC-721 callback reentrancy and accidental locked transfers.
6. **Safe ERC-2981 Royalty Handling:** `supportsInterface(0x2a55205a)` and `royaltyInfo()` are wrapped in `try/catch` (essential because POIDH v3 does not implement ERC-2981) and bounded by `royaltyAmount <= salePrice` to prevent underflow/DoS.
7. **Exact Payment & No Plain ETH Locking:** `buy()` requires `msg.value == price` and the contract omits `receive()`/`fallback()`.

## Verification
- Tested with Foundry unit tests, fuzz tests (256 runs), reentrancy attack simulation, and live mainnet fork tests across all 6 POIDH collections (`Arbitrum v1/v2/v3`, `Base v2/v3`, `Ethereum v3`).
