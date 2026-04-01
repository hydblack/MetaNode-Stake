import { useState, useEffect, useRef } from 'react';
import { Address, formatUnits, parseUnits, zeroAddress } from "viem";
import { useReadContract, useAccount, useWriteContract, useWaitForTransactionReceipt, usePublicClient, useBlockNumber } from 'wagmi'
import { stakeAbi } from '../../assets/abis/stake';
import styles from '../../styles/Withdraw.module.css';

const StakeContractAddress = (process.env.NEXT_PUBLIC_STAKE_ADDRESS as Address) || zeroAddress;
const Pid = 0;

export default function Withdraw() {
  const [stakedAmount, setStakedAmount] = useState('');
  const [inputAmount, setInputAmount] = useState('');
  const [unstakeTxHash, setUnstakeTxHash] = useState<string | undefined>(undefined);
  const [withdrawTxHash, setWithdrawTxHash] = useState<string | undefined>(undefined);
  const [isUnstakeSending, setIsUnstakeSending] = useState(false);
  const [isWithdrawSending, setIsWithdrawSending] = useState(false);
  const [unlockBlock, setUnlockBlock] = useState<number | null>(null);
  const [remainingBlocks, setRemainingBlocks] = useState<number>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const [avgBlockTime, setAvgBlockTime] = useState<number>(12);
  const [isFetchingTime, setIsFetchingTime] = useState(false);

  const { data: poolData } = useReadContract({
    address: StakeContractAddress,
    abi: stakeAbi,
    functionName: 'pool',
    args: [BigInt(Pid)],
  });
  const unstakeLockedBlocks = poolData?.[6] ? Number(poolData[6] as bigint) : 0;
  const cooldownMinutes = (unstakeLockedBlocks * avgBlockTime) / 60;

  const fetchAvgBlockTime = async () => {
    if (!publicClient) return;
    try {
      setIsFetchingTime(true);
      const latestBlock = await publicClient.getBlockNumber();
      const blockNumbers = [];
      for (let i = 0; i < 10; i++) {
        blockNumbers.push(latestBlock - BigInt(i));
      }
      const blocks = await Promise.all(
        blockNumbers.map(num => publicClient.getBlock({ blockNumber: num }))
      );
      const timestamps = blocks.map(b => Number(b.timestamp));
      let totalDiff = 0;
      for (let i = 1; i < timestamps.length; i++) {
        totalDiff += timestamps[i - 1] - timestamps[i];
      }
      const avg = totalDiff / (timestamps.length - 1);
      setAvgBlockTime(avg);
    } catch (error) {
      console.error('Failed to fetch block times', error);
    } finally {
      setIsFetchingTime(false);
    }
  };

  useEffect(() => {
    fetchAvgBlockTime();
    const interval = setInterval(fetchAvgBlockTime, 600000);
    return () => clearInterval(interval);
  }, [publicClient]);

  const { data: stakedBalance, refetch: refetchStakedBalance } = useReadContract({
    address: StakeContractAddress,
    abi: stakeAbi,
    functionName: 'stakingBalance',
    args: [BigInt(Pid), address as Address],
  });

  const { data: withdrawData, refetch: refetchWithdrawData } = useReadContract({
    address: StakeContractAddress,
    abi: stakeAbi,
    functionName: 'withdrawAmount',
    args: [BigInt(Pid), address as Address],
  });

  console.log('Withdraw Data:', withdrawData);

  const { writeContract } = useWriteContract();
  const { status: unstakeTxStatus } = useWaitForTransactionReceipt({ hash: unstakeTxHash as `0x${string}` | undefined });
  const { status: withdrawTxStatus } = useWaitForTransactionReceipt({ hash: withdrawTxHash as `0x${string}` | undefined });

  useEffect(() => {
    if (stakedBalance !== undefined) {
      setStakedAmount(formatUnits(stakedBalance, 18));
    }
  }, [stakedBalance]);

  const totalRequested = withdrawData?.[0] ? formatUnits(withdrawData[0], 18) : '0';
  const readyToWithdraw = withdrawData?.[1] ? formatUnits(withdrawData[1], 18) : '0';
  const pendingWithdraw = parseFloat(totalRequested) - parseFloat(readyToWithdraw);

  useEffect(() => {
    if (unstakeTxStatus === 'success') {
      if (publicClient) {
        publicClient.getBlockNumber().then(async (currentBlock) => {
          const targetBlock = Number(currentBlock) + unstakeLockedBlocks;
          setUnlockBlock(targetBlock);
          startCountdown(targetBlock);
        });
      }
      refetchStakedBalance();
      refetchWithdrawData();
      setInputAmount('');
      setUnstakeTxHash(undefined);
      setIsUnstakeSending(false);
    } else if (unstakeTxStatus === 'error') {
      setUnstakeTxHash(undefined);
      setIsUnstakeSending(false);
    }
    if (withdrawTxStatus === 'success') {
      refetchStakedBalance();
      refetchWithdrawData();
      setWithdrawTxHash(undefined);
      setIsWithdrawSending(false);
      setUnlockBlock(null);
      setRemainingBlocks(0);
      setRemainingSeconds(0);
    } else if (withdrawTxStatus === 'error') {
      setWithdrawTxHash(undefined);
      setIsWithdrawSending(false);
    }
  }, [unstakeTxStatus, withdrawTxStatus, refetchStakedBalance, refetchWithdrawData]);

  const startCountdown = async (targetBlock: number) => {
    if (intervalRef.current) clearInterval(intervalRef.current);

    const updateRemaining = async () => {
      if (!publicClient) return;
      const currentBlock = await publicClient.getBlockNumber();
      const remaining = targetBlock - Number(currentBlock);
      if (remaining <= 0) {
        setRemainingBlocks(0);
        setRemainingSeconds(0);
        setUnlockBlock(null);
        if (intervalRef.current) clearInterval(intervalRef.current);
        refetchWithdrawData();
        refetchStakedBalance();
      } else {
        setRemainingBlocks(remaining);
        setRemainingSeconds(remaining * avgBlockTime);
      }
    };

    await updateRemaining();
    intervalRef.current = setInterval(updateRemaining, 5000);
  };

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const handleUnstake = async () => {
    if (!isConnected) {
      alert('请先连接钱包');
      return;
    }
    if (!inputAmount || Number(inputAmount) <= 0) {
      alert('请输入大于 0 的数值');
      return;
    }

    setIsUnstakeSending(true);

    writeContract({
      address: StakeContractAddress,
      abi: stakeAbi,
      functionName: 'unstake',
      args: [BigInt(Pid), parseUnits(inputAmount, 18)],
    }, {
      onSuccess: async (hash) => {
        setUnstakeTxHash(hash);
      },
      onError: (error) => {
        alert('事务失败: ' + (error as Error).message);
        setIsUnstakeSending(false);
      },
    });
  };

  const handleWithdraw = () => {
    if (!isConnected) {
      alert('请先连接钱包');
      return;
    }
    setIsWithdrawSending(true);
    writeContract({
      address: StakeContractAddress,
      abi: stakeAbi,
      functionName: 'withdraw',
      args: [BigInt(Pid)],
    }, {
      onSuccess: (hash) => setWithdrawTxHash(hash),
      onError: (error) => {
        alert('事务失败: ' + error.message);
        setIsWithdrawSending(false);
      },
    });
  };

  const isUnstakeDisabled = !isConnected || isUnstakeSending;
  const isWithdrawDisabled = !isConnected || isWithdrawSending || parseFloat(readyToWithdraw) === 0;

  return (
    <div className={styles.page}>
      <h1>Withdraw</h1>
      <p>Unstake and withdraw your ETH</p>

      <div className={styles.card}>
        <div className={styles.statsContainer}>
          <div className={styles.statCard}>
            <h3>Staked Amount</h3>
            <p className={styles.statValue}>{parseFloat(stakedAmount || '0').toFixed(4)} ETH</p>
          </div>
          <div className={styles.statCard}>
            <h3>Available to Withdraw</h3>
            <p className={styles.statValue}>{parseFloat(totalRequested || '0').toFixed(4)} ETH</p>
          </div>
          <div className={styles.statCard}>
            <h3>Pending Withdraw</h3>
            <p className={styles.statValue}>{pendingWithdraw.toFixed(4)} ETH</p>
          </div>
        </div>

        <div className={styles.unstakeSection}>
          <h2>Unstake</h2>
          <label>Amount to Unstake</label>
          <input
            type="number"
            min="0"
            step="0.0001"
            value={inputAmount}
            onChange={e => setInputAmount(e.target.value)}
            placeholder="0.0"
            className={styles.input}
            disabled={!isConnected || isUnstakeSending}
          />
          <button
            onClick={handleUnstake}
            className={styles.button}
            disabled={isUnstakeDisabled}
          >
            {isUnstakeSending ? 'Unstaking...' : 'Unstake'}
          </button>
        </div>

        <div className={styles.withdrawSection}>
          <h2>Withdraw</h2>
          <div className={styles.withdrawCard}>
            <div>
              <h3>Ready to Withdraw</h3>
              <p className={styles.statValue}>{parseFloat(readyToWithdraw).toFixed(4)} ETH</p>
            </div>
            <div className={styles.cooldownInfo}>
              {cooldownMinutes.toFixed(0)} min cooldown
            </div>
          </div>
          <div className={styles.desc}>
            After unstaking, you need to wait {cooldownMinutes.toFixed(0)} minutes to withdraw.
          </div>
          <button
            onClick={handleWithdraw}
            className={styles.button}
            disabled={isWithdrawDisabled}
          >
            {isWithdrawSending ? 'Withdrawing...' : 'Withdraw'}
          </button>
        </div>
      </div>
    </div>
  );
}