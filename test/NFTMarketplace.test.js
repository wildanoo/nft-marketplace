const { expect } = require('chai');
const { ethers } = require('hardhat');

describe('NFTMarketplace', function () {
  let marketplace;
  let mockNFT;
  let owner;
  let seller;
  let buyer1;
  let buyer2;

  beforeEach(async function () {
    [owner, seller, buyer1, buyer2] = await ethers.getSigners();

    // Deploy mock NFT contract
    const MockNFT = await ethers.getContractFactory('MockERC721');
    mockNFT = await MockNFT.deploy('MockNFT', 'MNFT');
    await mockNFT.waitForDeployment();

    // Mint NFT to seller
    await mockNFT.mint(seller.address, 1);

    // Deploy marketplace
    const NFTMarketplace = await ethers.getContractFactory('NFTMarketplace');
    marketplace = await NFTMarketplace.deploy();
    await marketplace.waitForDeployment();
  });

  describe('Deployment', function () {
    it('Should set the right owner', async function () {
      expect(await marketplace.owner()).to.equal(owner.address);
    });

    it('Should return correct proof', async function () {
      const expectedProof = ethers.keccak256(
        ethers.toUtf8Bytes('I have done this homework myself')
      );
      expect(await marketplace.proof()).to.equal(expectedProof);
    });
  });

  describe('Listing NFT', function () {
    it('Should allow seller to list NFT', async function () {
      // Approve marketplace
      await mockNFT.connect(seller).approve(await marketplace.getAddress(), 1);

      // List NFT
      const minPrice = ethers.parseEther('1');
      const duration = 86400; // 1 day

      await expect(
        marketplace
          .connect(seller)
          .listNFT(await mockNFT.getAddress(), 1, minPrice, duration)
      ).to.emit(marketplace, 'AuctionCreated');
    });

    it("Should revert if seller doesn't own NFT", async function () {
      const minPrice = ethers.parseEther('1');
      const duration = 86400;

      await expect(
        marketplace
          .connect(buyer1)
          .listNFT(await mockNFT.getAddress(), 1, minPrice, duration)
      ).to.be.revertedWith("You don't own this NFT");
    });
  });

  describe('Bidding', function () {
    beforeEach(async function () {
      await mockNFT.connect(seller).approve(await marketplace.getAddress(), 1);
      await marketplace
        .connect(seller)
        .listNFT(await mockNFT.getAddress(), 1, ethers.parseEther('1'), 86400);
    });

    it('Should allow buyer to place bid', async function () {
      await expect(
        marketplace.connect(buyer1).placeBid(0, {
          value: ethers.parseEther('1.5'),
        })
      ).to.emit(marketplace, 'BidPlaced');
    });

    it('Should revert if bid is below minimum price', async function () {
      await expect(
        marketplace.connect(buyer1).placeBid(0, {
          value: ethers.parseEther('0.5'),
        })
      ).to.be.revertedWith('Bid below minimum price');
    });

    it('Should allow higher bid and refund previous bidder', async function () {
      // First bid
      await marketplace.connect(buyer1).placeBid(0, {
        value: ethers.parseEther('1.5'),
      });

      // Higher bid
      await marketplace.connect(buyer2).placeBid(0, {
        value: ethers.parseEther('2'),
      });

      // Check pending returns for buyer1
      const pendingReturn = await marketplace.pendingReturns(buyer1.address);
      expect(pendingReturn).to.equal(ethers.parseEther('1.5'));
    });
  });

  describe('Ending Auction', function () {
    beforeEach(async function () {
      await mockNFT.connect(seller).approve(await marketplace.getAddress(), 1);
      await marketplace.connect(seller).listNFT(
        await mockNFT.getAddress(),
        1,
        ethers.parseEther('1'),
        1 // 1 second duration for testing
      );

      await marketplace.connect(buyer1).placeBid(0, {
        value: ethers.parseEther('1.5'),
      });
    });

    it('Should transfer NFT to winner and process payment', async function () {
      // Wait for auction to end
      await ethers.provider.send('evm_increaseTime', [2]);
      await ethers.provider.send('evm_mine');

      await marketplace.endAuction(0);

      // Check NFT owner
      expect(await mockNFT.ownerOf(1)).to.equal(buyer1.address);

      // Check owner fee (1% of 1.5 ETH = 0.015 ETH)
      const ownerBalance = await marketplace.ownerBalance();
      expect(ownerBalance).to.equal(ethers.parseEther('0.015'));
    });

    it('Should revert if auction not ended', async function () {
      await expect(marketplace.endAuction(0)).to.be.revertedWith(
        'Auction not yet ended'
      );
    });
  });

  describe('Withdrawals', function () {
    it('Should allow users to withdraw funds', async function () {
      await mockNFT.connect(seller).approve(await marketplace.getAddress(), 1);
      await marketplace
        .connect(seller)
        .listNFT(await mockNFT.getAddress(), 1, ethers.parseEther('1'), 1);

      // Two bids
      await marketplace.connect(buyer1).placeBid(0, {
        value: ethers.parseEther('1.5'),
      });
      await marketplace.connect(buyer2).placeBid(0, {
        value: ethers.parseEther('2'),
      });

      // Withdraw for buyer1
      const balanceBefore = await ethers.provider.getBalance(buyer1.address);
      const tx = await marketplace.connect(buyer1).withdraw();
      const receipt = await tx.wait();
      const gasUsed = receipt.gasUsed * receipt.gasPrice;
      const balanceAfter = await ethers.provider.getBalance(buyer1.address);

      expect(balanceAfter).to.equal(
        balanceBefore + ethers.parseEther('1.5') - gasUsed
      );
    });

    it('Should allow owner to withdraw fees', async function () {
      await mockNFT.connect(seller).approve(await marketplace.getAddress(), 1);
      await marketplace
        .connect(seller)
        .listNFT(await mockNFT.getAddress(), 1, ethers.parseEther('1'), 1);

      await marketplace.connect(buyer1).placeBid(0, {
        value: ethers.parseEther('100'),
      });

      await ethers.provider.send('evm_increaseTime', [2]);
      await ethers.provider.send('evm_mine');
      await marketplace.endAuction(0);

      const ownerBalanceBefore = await ethers.provider.getBalance(
        owner.address
      );
      const tx = await marketplace.connect(owner).ownerWithdraw();
      const receipt = await tx.wait();
      const gasUsed = receipt.gasUsed * receipt.gasPrice;

      const ownerBalanceAfter = await ethers.provider.getBalance(owner.address);

      // Owner should receive 1% of 100 ETH = 1 ETH
      expect(ownerBalanceAfter).to.equal(
        ownerBalanceBefore + ethers.parseEther('1') - gasUsed
      );
    });
  });
});
