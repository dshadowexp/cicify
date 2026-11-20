import { Kafka } from "kafkajs";
import { randomUUID } from "node:crypto";

const redpanda = new Kafka({
    brokers: ["localhost:19092"],
});

const consumer = redpanda.consumer({ groupId: randomUUID() });

export async function connect() {
    try {
        await consumer.connect();
        await consumer.subscribe({ topic: "chat-room" });
        await consumer.run({
        eachMessage: async ({ topic, partition, message }) => {
            const formattedValue = JSON.parse(
            (message.value as Buffer).toString()
            );
            console.log(`${formattedValue.user}: ${formattedValue.message}`);
        },
        });
    } catch (error) {
        console.error("Error:", error);
    }
}
export async function disconnect() {
    try {
        await consumer.disconnect();
    } catch (error) {
        console.error("Error:", error);
    }
}
