import { redpanda } from "./client.ts";

const producer = redpanda.producer();

export async function produceKafkaMessage(topic: string, user: string) {
    try {
        await producer.connect();
        return async (message: string) => {
            await producer.send({
                topic,
                messages: [{ value: JSON.stringify({ message, user }) }],
            });
        };
    } catch (error) {
        console.error("Error:", error);
    }
}

export async function disconnectKafkaProducer() {
    try {
        await producer.disconnect();
    } catch (error) {
        console.error("Error:", error);
    }
}