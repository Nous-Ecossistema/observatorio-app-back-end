import type { MigrationInterface, QueryRunner } from 'typeorm'

export class InitSchema1796263702472 implements MigrationInterface {
  name = 'InitSchema1796263702472'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS unaccent`)
    await queryRunner.query(`CREATE TABLE "arquivo_imagem" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "bucket" character varying(63) NOT NULL, "objectKey" character varying(512) NOT NULL, "processedKey" character varying(512), "thumbnailKey" character varying(512), "mimeType" character varying(100) NOT NULL, "sizeBytes" integer NOT NULL, "width" integer, "height" integer, "observationId" integer NOT NULL, CONSTRAINT "UQ_9a2a19548f43d75e377776af4eb" UNIQUE ("objectKey"), CONSTRAINT "UQ_35a0ce992a32628b735886c905e" UNIQUE ("processedKey"), CONSTRAINT "UQ_5d99aca537a677e5fe9478fbb33" UNIQUE ("thumbnailKey"), CONSTRAINT "REL_8b8882476347f0fb99b6628940" UNIQUE ("observationId"), CONSTRAINT "PK_9dd10e8a5d6fe9845a7c0d288bb" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE TABLE "observacao" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "title" character varying(80) NOT NULL, "description" character varying(5000) NOT NULL, "location" character varying(255), "latitude" double precision, "longitude" double precision, "accuracy" double precision, "status" character varying(20) NOT NULL DEFAULT 'queued', "error" text, "version" integer NOT NULL DEFAULT '1', "metadataRevision" integer NOT NULL DEFAULT '1', "observedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "categoryId" integer NOT NULL, CONSTRAINT "PK_b237ffcce6a47fa246bd32be162" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE TABLE "categoria" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP WITH TIME ZONE, "code" character varying(64) NOT NULL, "name" character varying(120) NOT NULL, CONSTRAINT "UQ_465656bf3c64b2106e308fc164c" UNIQUE ("code"), CONSTRAINT "UQ_9945c4fc84463a0c5a1a5651a83" UNIQUE ("name"), CONSTRAINT "PK_f027836b77b84fb4c3a374dc70d" PRIMARY KEY ("id"))`)
    await queryRunner.query(`ALTER TABLE "arquivo_imagem" ADD CONSTRAINT "FK_8b8882476347f0fb99b6628940f" FOREIGN KEY ("observationId") REFERENCES "observacao"("id") ON DELETE CASCADE ON UPDATE NO ACTION`)
    await queryRunner.query(`ALTER TABLE "observacao" ADD CONSTRAINT "FK_8d19468944c37fd16ccb5d16388" FOREIGN KEY ("categoryId") REFERENCES "categoria"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "observacao" DROP CONSTRAINT "FK_8d19468944c37fd16ccb5d16388"`)
    await queryRunner.query(`ALTER TABLE "arquivo_imagem" DROP CONSTRAINT "FK_8b8882476347f0fb99b6628940f"`)
    await queryRunner.query(`DROP TABLE "categoria"`)
    await queryRunner.query(`DROP TABLE "observacao"`)
    await queryRunner.query(`DROP TABLE "arquivo_imagem"`)
    await queryRunner.query(`DROP EXTENSION IF EXISTS unaccent`)
  }
}
