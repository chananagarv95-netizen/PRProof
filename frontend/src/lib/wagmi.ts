import { connectorsForWallets, getDefaultConfig } from "@rainbow-me/rainbowkit";
import { injectedWallet } from "@rainbow-me/rainbowkit/wallets";
import { createConfig, http } from "wagmi";
import { sepolia } from "wagmi/chains";

/**
 * Wallet configuration.
 *
 * The WalletConnect project id is read from the environment and never
 * hardcoded. It identifies one developer's WalletConnect account, so a
 * checked-in copy is an account every other deployment would silently be
 * using -- and RainbowKit's default configuration refuses to start without
 * one, which is how such a fallback ends up committed in the first place.
 *
 * So there are two configurations. With a project id, the full RainbowKit
 * wallet list. Without one, injected wallets only: MetaMask and its siblings
 * still connect, which is all a browser demo needs, and the app starts on a
 * clean checkout with no accounts registered anywhere.
 */
const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "";

const APP_NAME = "PRProof";

// Sepolia's public endpoint is the fallback. It rate limits aggressively and
// verification reads the chain through it, so a real deployment should set
// NEXT_PUBLIC_SEPOLIA_RPC_URL to its own.
const transports = {
  [sepolia.id]: http(process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL || undefined),
};

export const walletConnectAvailable = projectId.length > 0;

export const config = walletConnectAvailable
  ? getDefaultConfig({
      appName: APP_NAME,
      projectId,
      chains: [sepolia],
      ssr: true,
      transports,
    })
  : createConfig({
      chains: [sepolia],
      connectors: connectorsForWallets(
        [{ groupName: "Installed", wallets: [injectedWallet] }],
        { appName: APP_NAME, projectId: "" }
      ),
      ssr: true,
      transports,
    });
