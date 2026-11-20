import { redpanda } from "./client.ts";

const admin = redpanda.admin();

export async function createKafkaTopic(
    topic: string,
    partitions?: number,
    replicas?: number
) {
    await admin.connect();
    const existingTopics = await admin.listTopics();
    if (!existingTopics.includes(topic)) {
        await admin.createTopics({
            topics: [
                {
                topic: topic,
                numPartitions: partitions ? partitions : 1,
                replicationFactor: replicas ? replicas : 1,
                },
            ],
        });
    }
    await admin.disconnect();
}
