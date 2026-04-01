import { useState, useEffect } from 'react';
import { Address, formatUnits, parseUnits, zeroAddress } from "viem";
import { useReadContract, useAccount, useBalance, useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { stakeAbi } from '../assets/abis/stake';
import styles from '../styles/Stake.module.css';

const StakeContractAddress = (process.env.NEXT_PUBLIC_STAKE_ADDRESS as Address) || zeroAddress;
const Pid = 0;

export default function Stake() {
  const [stakedAmount, setStakedAmount] = useState('');
  const [inputAmount, setInputAmount] = useState('');
  const [txHash, setTxHash] = useState<string | undefined>(undefined);
  const [isSending, setIsSending] = useState(false);
  const { address, isConnected } = useAccount();

  const { data: balance, refetch: refetchBalance } = useBalance({
    address: address,
    query: {
      enabled: isConnected,
      refetchInterval: 10000,
      refetchIntervalInBackground: false,
    }
  });

  const { data: poolData } = useReadContract({
    address: StakeContractAddress,
    abi: stakeAbi,
    functionName: 'pool',
    args: [BigInt(Pid)],
  });
  console.log('Pool Data:', poolData);

  const { data: stakedBalance, refetch: refetchStakedBalance } = useReadContract({
    address: StakeContractAddress,
    abi: stakeAbi,
    functionName: 'stakingBalance',
    args: [BigInt(Pid), address as Address],
  });

  const { writeContract } = useWriteContract();

  const { status: txStatus } = useWaitForTransactionReceipt({
    hash: txHash as `0x${string}` | undefined,
  })

  useEffect(() => {
    if (stakedBalance !== undefined) {
      const formatted = formatUnits(stakedBalance, 18);
      setStakedAmount(formatted);
    }
  }, [stakedBalance]);

  useEffect(() => {
    if (txStatus === 'success') {
      refetchBalance();
      refetchStakedBalance();
      setInputAmount('');
      setTxHash(undefined);
      setIsSending(false);
    } else if (txStatus === 'error') {
      setTxHash(undefined);
      setIsSending(false);
    }
  }, [txStatus, refetchBalance, refetchStakedBalance]);

  const handleStake = () => {
    if (!isConnected) {
      alert('请先连接钱包');
      return;
    }
    if (!inputAmount || Number(inputAmount) <= 0) {
      alert('请输入大于 0 的数值');
      return;
    }

    setIsSending(true);

    writeContract({
      address: StakeContractAddress,
      abi: stakeAbi,
      functionName: 'depositETH',
      value: parseUnits(inputAmount, 18),
    }, {
      onSuccess: (hash) => {
        setTxHash(hash);
      },
      onError: (error) => {
        alert('事务失败: ' + (error as Error).message);
        setIsSending(false);
      }
    });
  };

  const isDisabled = !isConnected || isSending;

  return (
    <div className={styles.page}>
      <h1>MetaNode Stake</h1>
      <p>Stake ETH to earn tokens</p>

      <div className={styles.card}>
        <h2>Staked Amount</h2>
        <p className={styles.stakedValue}>{parseFloat(stakedAmount || '0').toFixed(4)} ETH</p>

        <label>Amount to Stake</label>
        <input
          type="number"
          min="0"
          step="0.0001"
          value={inputAmount}
          onChange={e => setInputAmount(e.target.value)}
          placeholder="0.0"
          className={styles.input}
          disabled={!isConnected || isSending}
        />

        <p className={styles.balanceInfo}>
          Available: {balance ? `${parseFloat(formatUnits(balance.value, 18)).toFixed(4)} ETH` : 'Loading...'}
        </p>

        <button
          onClick={handleStake}
          className={styles.button}
          disabled={isDisabled}
        >
          {isSending ? 'Staking...' : 'Stake'}
        </button>
      </div>
    </div>
  );
}