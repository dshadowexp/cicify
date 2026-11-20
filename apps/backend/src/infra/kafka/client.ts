import { Kafka } from "kafkajs";
import { Config } from "@config/index.ts";

export const redpanda = new Kafka({
    brokers: Config.kafkaBrokers,
});
