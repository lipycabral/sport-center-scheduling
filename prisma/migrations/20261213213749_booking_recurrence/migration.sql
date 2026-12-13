-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "recurrence_group_id" UUID;

-- CreateIndex
CREATE INDEX "bookings_tenant_id_recurrence_group_id_idx" ON "bookings"("tenant_id", "recurrence_group_id");
