const hre = require("hardhat");

const TROPHY_MANAGER_ADDRESS = "0x0AA6d8e073A918AcCf73b5B031a95faDEe8211f7";

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with:", deployer.address);

  const NFTMarketplace = await hre.ethers.getContractFactory("NFTMarketplace");
  const marketplace = await NFTMarketplace.deploy();
  await marketplace.waitForDeployment();

  const marketplaceAddress = await marketplace.getAddress();
  console.log("NFTMarketplace deployed to:", marketplaceAddress);

  // Wait for confirmations before verification
  await marketplace.deploymentTransaction().wait(5);

  // Verify on Etherscan
  try {
    await hre.run("verify:verify", {
      address: marketplaceAddress,
      constructorArguments: [],
    });
  } catch (error) {
    if (!error.message.includes("Already Verified")) {
      console.error("Verification error:", error.message);
    }
  }

  // Submit to TrophyManager
  try {
    const trophyManager = await hre.ethers.getContractAt(
      ["function submitHomework(address contractAddress) external"],
      TROPHY_MANAGER_ADDRESS
    );
    const tx = await trophyManager.submitHomework(marketplaceAddress);
    await tx.wait();
    console.log("Submitted to TrophyManager");
  } catch (error) {
    console.error("TrophyManager error:", error.message);
  }

  console.log("\nDone! https://sepolia.etherscan.io/address/" + marketplaceAddress);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
