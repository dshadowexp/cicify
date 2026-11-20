import { redpanda } from "./client.ts";
import { randomUUID } from "node:crypto";

const consumer = redpanda.consumer({ groupId: randomUUID() });

export async function consumeKafkaMessages() {
    try {
        await consumer.connect();
        await consumer.subscribe({ topic: "chat-room" });
        await consumer.run({
            eachMessage: async ({ topic, partition, message }) => {
                const formattedValue = JSON.parse((message.value as Buffer).toString());
                console.log(`${formattedValue.user}: ${formattedValue.message}`);
            },
        });
    } catch (error) {
        console.error("Error:", error);
    }
}

export async function disconnectKafkaConsumer() {
    try {
        await consumer.disconnect();
    } catch (error) {
        console.error("Error:", error);
    }
}
