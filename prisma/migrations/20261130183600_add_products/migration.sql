-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "products" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "collection" TEXT NOT NULL,
    "collection_name" TEXT NOT NULL,
    "brand_attribution" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "category_slug" TEXT NOT NULL,
    "subcategory" TEXT NOT NULL,
    "subcategory_slug" TEXT NOT NULL,
    "price" DECIMAL(10,2),
    "original_price" DECIMAL(10,2),
    "discount_percent" INTEGER NOT NULL,
    "badge" TEXT NOT NULL,
    "is_best_seller" BOOLEAN NOT NULL,
    "is_featured" BOOLEAN NOT NULL,
    "is_new_arrival" BOOLEAN NOT NULL,
    "is_special_offer" BOOLEAN NOT NULL,
    "three_model_type" TEXT NOT NULL,
    "accent_color" TEXT NOT NULL,
    "short_description" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "images" TEXT[],
    "weight_options" JSONB NOT NULL,
    "origin" TEXT NOT NULL,
    "shelf_life" TEXT NOT NULL,
    "storage" TEXT NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "products_slug_key" ON "products"("slug");
