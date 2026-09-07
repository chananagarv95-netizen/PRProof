/**
 * Deploy PRProofRegistry.
 *
 * Reads SEPOLIA_RPC_URL and DEPLOYER_PRIVATE_KEY from the environment via
 * hardhat.config.js. Nothing is written to the repository; the deployment
 * record is printed for the operator to record deliberately.
 */
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const network = hre.network.name;
  const [deployer] = await hre.ethers.getSigners();

  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log(`network:  ${network}`);
  console.log(`deployer: ${deployer.address}`);
  console.log(`balance:  ${hre.ethers.formatEther(balance)} ETH`);

  if (balance === 0n) {
    throw new Error(
      "Deployer has no balance. Fund the address with Sepolia ETH before deploying."
    );
  }

  const Factory = await hre.ethers.getContractFactory("PRProofRegistry");
  const registry = await Factory.deploy();
  console.log("submitting deployment transaction...");
  await registry.waitForDeployment();

  const address = await registry.getAddress();
  const tx = registry.deploymentTransaction();
  const receipt = await tx.wait();

  const record = {
    network,
    chainId: Number((await hre.ethers.provider.getNetwork()).chainId),
    address,
    deploymentTx: tx.hash,
    blockNumber: receipt.blockNumber,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
  };

  console.log("\ndeployed:", JSON.stringify(record, null, 2));

  const out = path.join(__dirname, "..", "deployments", `${network}.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(record, null, 2));
  console.log(`\nrecord written to ${path.relative(process.cwd(), out)}`);
  console.log(
    `\nSet in frontend/.env.local:\n  NEXT_PUBLIC_CONTRACT_ADDRESS=${address}`
  );
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
