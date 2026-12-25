-- DropIndex
DROP INDEX "Customer_status_idx";

-- CreateIndex
CREATE INDEX "Customer_status_createdAt_idx" ON "Customer"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Customer_city_createdAt_idx" ON "Customer"("city", "createdAt");

-- CreateIndex
CREATE INDEX "Customer_country_createdAt_idx" ON "Customer"("country", "createdAt");

-- CreateIndex
CREATE INDEX "Customer_firstName_idx" ON "Customer"("firstName");

-- CreateIndex
CREATE INDEX "Customer_lastName_idx" ON "Customer"("lastName");

-- CreateIndex
CREATE INDEX "Customer_updatedAt_idx" ON "Customer"("updatedAt");

