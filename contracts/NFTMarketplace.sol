// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

abstract contract Homework {
    function proof() external pure returns (bytes32) {
        return keccak256("I have done this homework myself");
    }
}

contract NFTMarketplace is Homework, ReentrancyGuard {
    address public owner;
    uint256 public constant OWNER_FEE_PERCENTAGE = 1; // 1%
    uint256 public ownerBalance;
    
    struct Auction {
        address seller;
        address nftContract;
        uint256 tokenId;
        uint256 minPrice;
        uint256 deadline;
        address highestBidder;
        uint256 highestBid;
        bool ended;
    }
    
    // Mapping dari auction ID ke Auction
    mapping(uint256 => Auction) public auctions;
    uint256 public auctionCounter;
    
    // Mapping untuk track pending returns untuk bidders yang outbid
    mapping(address => uint256) public pendingReturns;
    
    event AuctionCreated(
        uint256 indexed auctionId,
        address indexed seller,
        address indexed nftContract,
        uint256 tokenId,
        uint256 minPrice,
        uint256 deadline
    );
    
    event BidPlaced(
        uint256 indexed auctionId,
        address indexed bidder,
        uint256 amount
    );
    
    event AuctionEnded(
        uint256 indexed auctionId,
        address indexed winner,
        uint256 amount
    );
    
    event OwnerWithdrawal(uint256 amount);
    
    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner can call this");
        _;
    }
    
    constructor() {
        owner = msg.sender;
    }
    
    /**
     * @dev Seller lists an ERC721 token for auction
     * @param nftContract Address of the ERC721 contract
     * @param tokenId Token ID to be auctioned
     * @param minPrice Minimum price for first bid (can be 0)
     * @param duration Duration of auction in seconds
     */
    function listNFT(
        address nftContract,
        uint256 tokenId,
        uint256 minPrice,
        uint256 duration
    ) external returns (uint256) {
        require(duration > 0, "Duration must be greater than 0");
        
        IERC721 nft = IERC721(nftContract);
        require(nft.ownerOf(tokenId) == msg.sender, "You don't own this NFT");
        require(
            nft.getApproved(tokenId) == address(this) || 
            nft.isApprovedForAll(msg.sender, address(this)),
            "Marketplace not approved to transfer NFT"
        );
        
        uint256 auctionId = auctionCounter++;
        uint256 deadline = block.timestamp + duration;
        
        auctions[auctionId] = Auction({
            seller: msg.sender,
            nftContract: nftContract,
            tokenId: tokenId,
            minPrice: minPrice,
            deadline: deadline,
            highestBidder: address(0),
            highestBid: 0,
            ended: false
        });
        
        emit AuctionCreated(
            auctionId,
            msg.sender,
            nftContract,
            tokenId,
            minPrice,
            deadline
        );
        
        return auctionId;
    }
    
    /**
     * @dev Place a bid on an auction
     * @param auctionId ID of the auction
     */
    function placeBid(uint256 auctionId) external payable nonReentrant {
        Auction storage auction = auctions[auctionId];
        
        require(!auction.ended, "Auction has ended");
        require(block.timestamp < auction.deadline, "Auction deadline passed");
        require(msg.sender != auction.seller, "Seller cannot bid");
        require(msg.value > 0, "Bid must be greater than 0");
        
        // Check if bid meets minimum price
        if (auction.highestBid == 0) {
            require(msg.value >= auction.minPrice, "Bid below minimum price");
        } else {
            require(msg.value > auction.highestBid, "Bid must be higher than current highest bid");
        }
        
        // Return funds to previous highest bidder
        if (auction.highestBidder != address(0)) {
            pendingReturns[auction.highestBidder] += auction.highestBid;
        }
        
        auction.highestBidder = msg.sender;
        auction.highestBid = msg.value;
        
        emit BidPlaced(auctionId, msg.sender, msg.value);
    }
    
    /**
     * @dev End an auction and transfer NFT to winner
     * @param auctionId ID of the auction to end
     */
    function endAuction(uint256 auctionId) external nonReentrant {
        Auction storage auction = auctions[auctionId];
        
        require(!auction.ended, "Auction already ended");
        require(block.timestamp >= auction.deadline, "Auction not yet ended");
        
        auction.ended = true;
        
        // If there was a bidder, transfer NFT and process payment
        if (auction.highestBidder != address(0)) {
            // Calculate owner fee (1%)
            uint256 ownerFee = (auction.highestBid * OWNER_FEE_PERCENTAGE) / 100;
            uint256 sellerAmount = auction.highestBid - ownerFee;
            
            // Add owner fee to owner balance
            ownerBalance += ownerFee;
            
            // Transfer payment to seller
            pendingReturns[auction.seller] += sellerAmount;
            
            // Transfer NFT to winner
            IERC721(auction.nftContract).safeTransferFrom(
                auction.seller,
                auction.highestBidder,
                auction.tokenId
            );
            
            emit AuctionEnded(auctionId, auction.highestBidder, auction.highestBid);
        } else {
            // No bids, auction ended without sale
            emit AuctionEnded(auctionId, address(0), 0);
        }
    }
    
    /**
     * @dev Withdraw accumulated funds
     */
    function withdraw() external nonReentrant {
        uint256 amount = pendingReturns[msg.sender];
        require(amount > 0, "No funds to withdraw");
        
        pendingReturns[msg.sender] = 0;
        
        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "Transfer failed");
    }
    
    /**
     * @dev Owner withdraws accumulated fees
     */
    function ownerWithdraw() external onlyOwner nonReentrant {
        uint256 amount = ownerBalance;
        require(amount > 0, "No fees to withdraw");
        
        ownerBalance = 0;
        
        (bool success, ) = payable(owner).call{value: amount}("");
        require(success, "Transfer failed");
        
        emit OwnerWithdrawal(amount);
    }
    
    /**
     * @dev Get auction details
     */
    function getAuction(uint256 auctionId) external view returns (
        address seller,
        address nftContract,
        uint256 tokenId,
        uint256 minPrice,
        uint256 deadline,
        address highestBidder,
        uint256 highestBid,
        bool ended
    ) {
        Auction storage auction = auctions[auctionId];
        return (
            auction.seller,
            auction.nftContract,
            auction.tokenId,
            auction.minPrice,
            auction.deadline,
            auction.highestBidder,
            auction.highestBid,
            auction.ended
        );
    }
}
