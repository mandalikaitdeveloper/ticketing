-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "LogActivities" AS ENUM ('CREATE', 'UPDATE', 'DELETE', 'CLEAN', 'LOGIN', 'LOGOUT');

-- CreateEnum
CREATE TYPE "IntegrationClientStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "SsoSessionEndReason" AS ENUM ('LOGOUT', 'BACKCHANNEL', 'REUSE');

-- CreateTable
CREATE TABLE "logging_activities" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "activity" "LogActivities" NOT NULL,
    "description" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "logging_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_clients" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "domain" VARCHAR(255),
    "description" TEXT,
    "scopes" TEXT[],
    "status" "IntegrationClientStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by" VARCHAR(100) NOT NULL,
    "updated_by" VARCHAR(100),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "integration_clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_api_keys" (
    "id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "key_prefix" VARCHAR(16) NOT NULL,
    "key_hash" CHAR(64) NOT NULL,
    "label" VARCHAR(100) NOT NULL,
    "expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "revoked_by" VARCHAR(100),
    "last_used_at" TIMESTAMP(3),
    "last_used_ip" VARCHAR(64),
    "created_by" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "integration_api_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sso_sessions" (
    "id" TEXT NOT NULL,
    "sub" VARCHAR(64) NOT NULL,
    "sid" VARCHAR(64) NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "is_system" BOOLEAN NOT NULL,
    "division" VARCHAR(100),
    "position" VARCHAR(100),
    "permissions" TEXT[],
    "id_token" TEXT NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "ended_at" TIMESTAMP(3),
    "end_reason" "SsoSessionEndReason",

    CONSTRAINT "sso_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "jti" VARCHAR(64) NOT NULL,
    "session_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "replaced_by_id" TEXT,
    "user_agent" VARCHAR(500),
    "ip" VARCHAR(45),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "logging_activities_email_activity_idx" ON "logging_activities"("email", "activity");

-- CreateIndex
CREATE INDEX "logging_activities_created_at_idx" ON "logging_activities"("created_at");

-- CreateIndex
CREATE INDEX "logging_activities_activity_created_at_idx" ON "logging_activities"("activity", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "integration_clients_code_key" ON "integration_clients"("code");

-- CreateIndex
CREATE INDEX "integration_clients_status_name_idx" ON "integration_clients"("status", "name");

-- CreateIndex
CREATE INDEX "integration_clients_updated_at_idx" ON "integration_clients"("updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "integration_api_keys_key_prefix_key" ON "integration_api_keys"("key_prefix");

-- CreateIndex
CREATE UNIQUE INDEX "integration_api_keys_key_hash_key" ON "integration_api_keys"("key_hash");

-- CreateIndex
CREATE INDEX "integration_api_keys_client_id_revoked_at_idx" ON "integration_api_keys"("client_id", "revoked_at");

-- CreateIndex
CREATE INDEX "sso_sessions_sid_idx" ON "sso_sessions"("sid");

-- CreateIndex
CREATE INDEX "sso_sessions_sub_idx" ON "sso_sessions"("sub");

-- CreateIndex
CREATE INDEX "sso_sessions_expires_at_idx" ON "sso_sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_jti_key" ON "refresh_tokens"("jti");

-- CreateIndex
CREATE INDEX "refresh_tokens_session_id_idx" ON "refresh_tokens"("session_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

-- AddForeignKey
ALTER TABLE "integration_api_keys" ADD CONSTRAINT "integration_api_keys_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "integration_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sso_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

