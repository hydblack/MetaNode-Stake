import React, { useEffect, useState } from 'react'
import { stakeAbi } from '../../assets/abis/stake';
import { useAccount, useReadContract, useWaitForTransactionReceipt, useWatchContractEvent, useWriteContract } from 'wagmi';
import { Address, formatUnits, zeroAddress } from 'viem';
import styles from '../../styles/Claim.module.css';

const StakeContractAddress = (process.env.NEXT_PUBLIC_STAKE_ADDRESS as Address) || zeroAddress;
const Pid = 0;

export default function Claim() {
  const { address, isConnected } = useAccount();
  const [claimLoading, setClaimLoading] = useState(false);
  const [claimTxHash, setClaimTxHash] = useState<string | undefined>(undefined);
  const { data, refetch, isLoading: isDataLoading } = useReadContract({
    address: StakeContractAddress,
    abi: stakeAbi,
    functionName: 'user',
    args: [BigInt(Pid), address as Address],
  });
  const { data: pendingMetaNodeData, refetch: refetchPendingMetaNode, isLoading: isPendingMetaNodeLoading } = useReadContract({
    address: StakeContractAddress,
    abi: stakeAbi,
    functionName: 'pendingMetaNode',
    args: [BigInt(Pid), address as Address],
  });
  console.log('User data:', data);
  const stakedAmount = data?.[0] ? formatUnits(data[0], 18) : '0';
  const finishedMetaNodes = data?.[1] ? formatUnits(data[1], 18) : '0';
  const pendingMetaNode = pendingMetaNodeData ? formatUnits(pendingMetaNodeData, 18) : '0';
  const { writeContract } = useWriteContract();
  const { status: claimTxStatus } = useWaitForTransactionReceipt({
    hash: claimTxHash as `0x${string}` | undefined,
  });
  useEffect(() => {
    if (claimTxStatus === 'success') {
      refetch();
      setClaimTxHash(undefined);
      setClaimLoading(false);
    } else if (claimTxStatus === 'error') {
      setClaimTxHash(undefined);
      setClaimLoading(false);
    }
  }, [claimTxStatus]);
  const handleClaim = () => {
    if (!isConnected) {
      alert('请先连接钱包');
      return;
    }
    setClaimLoading(true);
    writeContract({
      address: StakeContractAddress,
      abi: stakeAbi,
      functionName: 'claim',
      args: [BigInt(Pid)]
    }, {
      onSuccess: (hash) => setClaimTxHash(hash),
      onError: (error) => {
        alert('事务失败: ' + error.message);
        setClaimLoading(false);
      },
    });
  };
  useEffect(() => {
    if (!isConnected) return;
    const interval = setInterval(() => refetchPendingMetaNode(), 10000);
    return () => clearInterval(interval);
  }, [isConnected, refetchPendingMetaNode]);

  useWatchContractEvent({
    address: StakeContractAddress,
    abi: stakeAbi,
    eventName: 'Deposit',
    onLogs: () => refetchPendingMetaNode(),
  });
  useWatchContractEvent({
    address: StakeContractAddress,
    abi: stakeAbi,
    eventName: 'RequestUnstake',
    onLogs: () => refetchPendingMetaNode(),
  });
  useWatchContractEvent({
    address: StakeContractAddress,
    abi: stakeAbi,
    eventName: 'Claim',
    onLogs: () => refetchPendingMetaNode(),
  });
  return (
    <div className={styles.container}>
      <div className={styles.cardContainer}>
        <div className={styles.card}>
          <h3>用户质押的代币数量</h3>
          <p>
            {isDataLoading ? '...' : parseFloat(stakedAmount).toFixed(4)}
            <span>ETH</span>
          </p>
        </div>
        <div className={styles.card}>
          <h3>已领取的 MetaNode</h3>
          <p>
            {isDataLoading ? '...' : parseFloat(finishedMetaNodes).toFixed(4)}
            <span>MN</span>
          </p>
        </div>
        <div className={styles.card}>
          <h3>可领取的 MetaNode</h3>
          <p>
            {isDataLoading ? '...' : parseFloat(pendingMetaNode).toFixed(4)}
            <span>MN</span>
          </p>
        </div>
      </div>

      <button
        onClick={handleClaim}
        disabled={!isConnected || claimLoading || Number(pendingMetaNode) === 0}
        className={styles.claimButton}
      >
        {claimLoading ? (
          <>
            <span className={styles.loadingSpinner}></span>
            Processing...
          </>
        ) : (
          'Claim Rewards'
        )}
      </button>

      {!isConnected && (
        <p style={{ marginTop: '1rem', color: '#6b7280', fontSize: '0.875rem' }}>
          Please connect your wallet to view and claim rewards.
        </p>
      )}
    </div>
  )
}