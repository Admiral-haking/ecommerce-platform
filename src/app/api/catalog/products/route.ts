import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { connectMongoose } from '@/lib/mongoose';
import { jsonError } from '@/lib/http';
import { createProduct, listProducts } from '@/catalog/services/productService';
import { subtreeIds } from '@/catalog/services/categoryService';
import { requirePermission } from '@/lib/auth';
import ProductTypeModel from '@/catalog/models/ProductType';

export const runtime = 'nodejs';

export async function GET(req: NextRequest): Promise<NextResponse> {
  await connectMongoose();
  const params = req.nextUrl.searchParams;
  const productTypeId = params.get('productTypeId') ?? undefined;
  const categoryId = params.get('categoryId') ?? undefined;
  const q = params.get('q') ?? undefined;
  const limitParam = params.get('limit');
  const skipParam = params.get('skip');
  const limit = limitParam ? Number(limitParam) : undefined;
  const skip = skipParam ? Number(skipParam) : undefined;
  if ((limit !== undefined && Number.isNaN(limit)) || (skip !== undefined && Number.isNaN(skip))) {
    return jsonError(400, 'Invalid pagination parameters');
  }
  const statusParam = params
    .getAll('status')
    .filter((value) => ['draft', 'active', 'archived'].includes(value)) as (
    | 'draft'
    | 'active'
    | 'archived'
  )[];
  const status = statusParam.length > 0 ? statusParam : undefined;

  const attrFilters: Record<string, string | string[]> = {};
  params.forEach((value, key) => {
    if (key.startsWith('attr.')) {
      const attrKey = key.slice(5);
      const allValues = params.getAll(key);
      attrFilters[attrKey] = allValues.length > 1 ? allValues : value;
    }
  });

  let categoryIds: Types.ObjectId[] | undefined;
  if (categoryId) {
    if (!/^[0-9a-fA-F]{24}$/.test(categoryId)) {
      return jsonError(400, 'Invalid categoryId');
    }
    try {
      categoryIds = await subtreeIds(categoryId);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to resolve category subtree';
      const status = message === 'Category not found' ? 404 : 400;
      return jsonError(status, message);
    }
  }

  const result = await listProducts({
    productTypeId,
    categoryIds,
    q,
    attrFilters,
    limit,
    skip,
    status,
  });

  const serializedProducts = result.items.map((item) => item.toObject({ depopulate: true }));

  const productTypeIds = Array.from(
    new Set(
      serializedProducts
        .map((product) => product.productTypeId?.toString())
        .filter((value): value is string => typeof value === 'string' && value.length > 0),
    ),
  );

  const productTypes = productTypeIds.length
    ? await ProductTypeModel.find({ _id: { $in: productTypeIds } }, { name: 1 })
        .lean()
        .then((rows) => rows.map((row) => ({ id: row._id.toString(), name: row.name ?? '' })))
    : [];

  const productTypeMap = new Map(productTypes.map((item) => [item.id, item.name]));

  const products = serializedProducts.map((product) => {
    const variants = Array.isArray(product.variants) ? product.variants : [];
    let minPrice: number | undefined;
    let maxPrice: number | undefined;
    let inventoryTotal = 0;

    variants.forEach((variant) => {
      const priceAmount = Number((variant?.price as { amount?: unknown })?.amount ?? Number.NaN);
      if (!Number.isNaN(priceAmount)) {
        if (minPrice === undefined || priceAmount < minPrice) {
          minPrice = priceAmount;
        }
        if (maxPrice === undefined || priceAmount > maxPrice) {
          maxPrice = priceAmount;
        }
      }

      const quantity = Number((variant?.inventory as { quantity?: unknown })?.quantity ?? Number.NaN);
      if (!Number.isNaN(quantity)) {
        inventoryTotal += quantity;
      }
    });

    const createdAtValue = product.createdAt;
    const updatedAtValue = product.updatedAt;

    const createdAt = createdAtValue instanceof Date ? createdAtValue.toISOString() : undefined;
    const updatedAt = updatedAtValue instanceof Date ? updatedAtValue.toISOString() : undefined;

    const productTypeIdValue = product.productTypeId?.toString() ?? '';

    return {
      id: product._id?.toString() ?? '',
      title: product.title ?? '',
      slug: product.slug ?? '',
      status: product.status ?? 'draft',
      productTypeId: productTypeIdValue,
      productTypeName: productTypeMap.get(productTypeIdValue) ?? '-',
      variantCount: variants.length,
      minPrice,
      maxPrice,
      inventoryTotal,
      createdAt,
      updatedAt,
    };
  });

  return NextResponse.json({ products, total: result.total });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  await connectMongoose();
  await requirePermission(req, 'products:write');
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return jsonError(400, 'Invalid JSON body');
  }

  try {
    const product = await createProduct(payload);
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create product';
    return jsonError(400, message);
  }
}
