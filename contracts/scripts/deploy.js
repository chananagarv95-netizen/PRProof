const hre = require("hardhat");

async function main() {
  const PRProofRegistry = await hre.ethers.getContractFactory("PRProofRegistry");
  const registry = await PRProofRegistry.deploy();

  await registry.waitForDeployment();

  console.log(`PRProofRegistry deployed to ${await registry.getAddress()}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
