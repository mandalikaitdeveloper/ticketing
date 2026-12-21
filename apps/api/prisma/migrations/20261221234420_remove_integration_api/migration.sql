-- DropForeignKey
ALTER TABLE "integration_api_keys" DROP CONSTRAINT "integration_api_keys_client_id_fkey";

-- DropTable
DROP TABLE "integration_api_keys";

-- DropTable
DROP TABLE "integration_clients";

-- DropEnum
DROP TYPE "IntegrationClientStatus";

