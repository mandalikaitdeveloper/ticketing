import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { QUEUES } from "../../../config/queue.js";
import {
    bootstrapTargetMissed, getTargetMissedQueue, TARGET_MISSED_SCHEDULER_ID,
} from "../../../modules/application/ticket/notification/jobs/target-missed.queue.js";
import {
    bootstrapNotificationRetention, getNotificationRetentionQueue, NOTIFICATION_RETENTION_SCHEDULER_ID,
} from "../../../modules/application/ticket/notification/jobs/notification-retention.queue.js";

// J09: the scheduler bootstrap of the two notification jobs, against the Redis instance of this slot only (plan N7).
beforeAll(async () => {
    await bootstrapTargetMissed();
    await bootstrapNotificationRetention();
});
afterAll(async () => {
    await getTargetMissedQueue().removeJobScheduler(TARGET_MISSED_SCHEDULER_ID);
    await getNotificationRetentionQueue().removeJobScheduler(NOTIFICATION_RETENTION_SCHEDULER_ID);
    await getTargetMissedQueue().close();
    await getNotificationRetentionQueue().close();
});

describe("notification schedulers", () => {
    test("the target job runs every 5 minutes in Asia/Jakarta under a fixed id", async () => {
        expect(TARGET_MISSED_SCHEDULER_ID).toBe("notification-target-missed");
        const scheduler = await getTargetMissedQueue().getJobScheduler(TARGET_MISSED_SCHEDULER_ID);
        expect(scheduler).toMatchObject({ key: "notification-target-missed", pattern: "*/5 * * * *", tz: "Asia/Jakarta" });
    });

    test("the retention job runs at 02:30 in Asia/Jakarta under a fixed id", async () => {
        expect(NOTIFICATION_RETENTION_SCHEDULER_ID).toBe("notification-retention");
        const scheduler = await getNotificationRetentionQueue().getJobScheduler(NOTIFICATION_RETENTION_SCHEDULER_ID);
        expect(scheduler).toMatchObject({ key: "notification-retention", pattern: "30 2 * * *", tz: "Asia/Jakarta" });
    });

    test("a second bootstrap keeps one scheduler of each id", async () => {
        await bootstrapTargetMissed();
        await bootstrapNotificationRetention();
        const targetSchedulers = await getTargetMissedQueue().getJobSchedulers();
        expect(targetSchedulers.filter((item) => item.key === TARGET_MISSED_SCHEDULER_ID)).toHaveLength(1);
        const retentionSchedulers = await getNotificationRetentionQueue().getJobSchedulers();
        expect(retentionSchedulers.filter((item) => item.key === NOTIFICATION_RETENTION_SCHEDULER_ID)).toHaveLength(1);
    });

    test("the queue names are registered in QUEUES", () => {
        expect(QUEUES.NOTIFICATION_TARGET_MISSED).toContain("notification-target-missed");
        expect(QUEUES.NOTIFICATION_RETENTION).toContain("notification-retention");
    });
});
