import { useState, useEffect } from 'react';
import { Address, formatUnits, parseUnits, zeroAddress } from "viem";
import { useReadContract, useAccount, useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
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
  const { address, isConnected } = useAccount();

  const { data: poolData } = useReadContract({
    address: StakeContractAddress,
    abi: stakeAbi,
    functionName: 'pool',
    args: [BigInt(Pid)],
  });
  // 以太坊（包括主网和 Sepolia 测试网）的平均出块时间约为 12 秒
  const unstakeLockedBlocks = poolData?.[6] ? Number(poolData[6] as bigint) : 0;
  const cooldownTime = (unstakeLockedBlocks * 12) / 60; // 计算冷却时间（分钟）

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

  const { writeContract } = useWriteContract();

  const { status: unstakeTxStatus } = useWaitForTransactionReceipt({
    hash: unstakeTxHash as `0x${string}` | undefined,
  });

  const { status: withdrawTxStatus } = useWaitForTransactionReceipt({
    hash: withdrawTxHash as `0x${string}` | undefined,
  });

  useEffect(() => {
    if (stakedBalance !== undefined) {
      const formatted = formatUnits(stakedBalance, 18);
      setStakedAmount(formatted);
    }
  }, [stakedBalance]);

  const totalRequested = withdrawData?.[0] ? formatUnits(withdrawData[0], 18) : '0';
  const readyToWithdraw = withdrawData?.[1] ? formatUnits(withdrawData[1], 18) : '0';
  const pendingWithdraw = parseFloat(totalRequested) - parseFloat(readyToWithdraw);

  useEffect(() => {
    if (unstakeTxStatus === 'success') {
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
    } else if (withdrawTxStatus === 'error') {
      setWithdrawTxHash(undefined);
      setIsWithdrawSending(false);
    }
  }, [unstakeTxStatus, withdrawTxStatus]);

  const handleUnstake = () => {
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
      args: [BigInt(Pid), parseUnits(inputAmount, 18)]
    }, {
      onSuccess: (hash) => {
        setUnstakeTxHash(hash);
      },
      onError: (error) => {
        alert('事务失败: ' + (error as Error).message);
        setIsUnstakeSending(false);
      }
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
      args: [BigInt(Pid)]
    }, {
      onSuccess: (hash) => setWithdrawTxHash(hash),
      onError: (error) => {
        alert('事务失败: ' + error.message);
        setIsWithdrawSending(false);
      },
    });
  };

  const isUnstakeDisabled = !isConnected || isUnstakeSending;
  const isWithdrawDisabled = !isConnected || isWithdrawSending;

  return (
    <div className={styles.page}>
      <h1>Withdraw</h1>
      <p>Unstake and withdraw your ETH</p>

      <div className={styles.card}>
        <div className={styles.statsContainer}>
          <div className={styles.statCard}>
            <h3>Staked Amount</h3>
            <p className={styles.statValue}>{stakedAmount} ETH</p>
          </div>
          <div className={styles.statCard}>
            <h3>Available to Withdraw</h3>
            <p className={styles.statValue}>{readyToWithdraw} ETH</p>
          </div>
          <div className={styles.statCard}>
            <h3>Pending Withdraw</h3>
            <p className={styles.statValue}>{totalRequested} ETH</p>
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
              <p className={styles.statValue}>{readyToWithdraw} ETH</p>
            </div>
            <div className={styles.cooldownInfo}>{cooldownTime.toFixed(0)} min cooldown</div>
          </div>
          <div className={styles.desc}>
            After unstaking, you need to wait {cooldownTime.toFixed(0)} minutes to withdraw.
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