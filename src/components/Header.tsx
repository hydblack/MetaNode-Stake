import Link from 'next/link';
import { useRouter } from 'next/router';
import { ConnectButton, Web3Provider } from 'my-web3-connector';

export default function Header() {
  const router = useRouter();

  const isActive = (path: string) => router.pathname === path;

  return (
    <header className="page-header">
      <Link href="/" className="header-title">
        MetaNode Stake
      </Link>
      <nav className="header-nav">
        <Link
          href="/"
          className={`header-tab ${isActive('/') ? 'header-tab-active' : ''}`}
        >
          Stake
        </Link>
        <Link
          href="/withdraw"
          className={`header-tab ${isActive('/withdraw') ? 'header-tab-active' : ''}`}
        >
          Withdraw
        </Link>
        <Link
          href="/claim"
          className={`header-tab ${isActive('/claim') ? 'header-tab-active' : ''}`}
        >
          Claim
        </Link>
      </nav>
      <Web3Provider>
        <ConnectButton />
      </Web3Provider>
    </header>
  );
}
