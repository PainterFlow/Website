export async function inBatches<T>(items: T[], task: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += 4) {
    const results = await Promise.allSettled(items.slice(i, i + 4).map(task));
    const failed = results.find(result => result.status === "rejected");
    if (failed) throw failed.reason;
  }
}
