# NFT Marketplace

An ERC721 auction marketplace built with Solidity. Users can list NFTs for timed auctions, place bids, and the contract handles automatic refunds for outbid participants.

## Features

- List ERC721 tokens for auction with optional minimum price
- Place bids (previous bidders get automatic refunds)
- Anyone can finalize auctions after deadline
- 1% fee goes to contract owner
- Inherits `Homework.sol` with `proof()` function

## Setup

```bash
npm install
cp .env.example .env
```

Fill in `.env`:
```
SEPOLIA_RPC_URL=<your infura/alchemy endpoint>
PRIVATE_KEY=<your wallet private key>
ETHERSCAN_API_KEY=<your etherscan api key>
```

You'll need some Sepolia ETH for gas. Get it from https://sepoliafaucet.com/

## Deploy

```bash
npm run deploy
```

This will deploy to Sepolia, verify on Etherscan, and submit to TrophyManager.

## Contract Functions

| Function | Description |
|----------|-------------|
| `listNFT(nftContract, tokenId, minPrice, duration)` | List an NFT for auction |
| `placeBid(auctionId)` | Place a bid (send ETH with tx) |
| `endAuction(auctionId)` | Finalize auction after deadline |
| `withdraw()` | Withdraw your funds |
| `ownerWithdraw()` | Owner withdraws accumulated fees |

## Security

- ReentrancyGuard on all external calls
- Pull payment pattern for withdrawals
- Checks-Effects-Interactions pattern

## License

MIT
