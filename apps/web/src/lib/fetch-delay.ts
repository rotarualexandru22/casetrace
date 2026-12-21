// The demo's stand-in for a slow case system: work handed out takes 3 to 5 seconds to arrive.
const fetchDelay = () => new Promise((resolve) => setTimeout(resolve, 3000 + Math.random() * 2000));

// Waits out the simulated delay whether the request succeeds or fails, then settles with it.
export async function settleSlowly<T>(work: Promise<T>): Promise<T> {
  const [result] = await Promise.allSettled([work, fetchDelay()]);
  if (result.status === "rejected") throw result.reason;
  return result.value;
}
