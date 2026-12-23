import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  GroqBuilderBase,
  IGroqBuilder,
  InferResultItem,
  InferResultType,
} from "../../groq-builder";
import { q, SchemaConfig } from "../../tests/schemas/nextjs-sanity-fe";
import { executeBuilder } from "../../tests/mocks/executeQuery";
import { mock } from "../../tests/mocks/nextjs-sanity-fe-mocks";
import { Simplify, SimplifyDeep } from "../../types/utils";
import { getSubquery } from "../../tests/getSubquery";
import { ExtractDocumentTypes } from "../../types/document-types";
import { ExtractConditionalProjectionTypes } from "./conditional-types";

const data = mock.generateSeedData({
  products: mock.array(5, (i) =>
    mock.product({ slug: mock.slug({ current: `product-slug-${i}` }) })
  ),
});

type AllDocTypes = ExtractDocumentTypes<SchemaConfig["schemaTypes"]>;

describe("conditionalByType", () => {
  const conditionalByType = getSubquery(q)
    .asType() // All types
    .conditionalByType({
      // There are 3 ways to select data:
      // 1. Using a raw object (ProjectionMap)
      variant: { name: true, price: "price" },
      // 2. Using a callback that returns an object (ProjectionMap)
      // (because the `q` is strongly-typed)
      product: (q) => ({
        name: q.field("name"),
        slug: q.field("slug.current"),
      }),
      // 3. Using a callback that returns any query
      // (for advanced use-cases)
      category: (q) =>
        q.project({
          name: true,
          slug: q.field("slug.current"),
        }),
    });

  type ExpectedConditionalUnion =
    | { _type: Exclude<AllDocTypes, "variant" | "product" | "category"> }
    | { _type: "variant"; name: string; price: number }
    | { _type: "product"; name: string; slug: string }
    | { _type: "category"; name: string; slug: string };

  it('should have a "spreadable" signature', () => {
    expectTypeOf<SimplifyDeep<typeof conditionalByType>>().toEqualTypeOf<
      SimplifyDeep<{
        "[CONDITIONAL] [BY_TYPE]": IGroqBuilder<ExpectedConditionalUnion>;
      }>
    >();

    expect(conditionalByType).toMatchObject({
      "[CONDITIONAL] [BY_TYPE]": expect.any(GroqBuilderBase),
    });
  });

  describe("multiple conditionals can be spread", () => {
    const qMultiple = q.star.project((q) => ({
      ...q.conditionalByType({
        variant: { price: true },
        product: { slug: "slug.current" },
      }),
      ...q.conditionalByType(
        {
          category: { description: true },
          style: { name: true },
          // Overlapping conditional for "product":
          product: { name: true },
        },
        { key: "unique-key" }
      ),
    }));

    it("should infer the correct type", () => {
      type ActualItem = Simplify<InferResultItem<typeof qMultiple>>;

      type ExpectedItem =
        | {
            _type: Exclude<
              AllDocTypes,
              "variant" | "product" | "category" | "style"
            >;
          }
        | { _type: "variant"; price: number }
        | { _type: "product"; slug: string; name: string }
        | { _type: "category"; description: string | null }
        | { _type: "style"; name: string | null };

      type Remainder = Exclude<ActualItem, ExpectedItem>;
      expectTypeOf<Remainder>().toEqualTypeOf<never>();
      expectTypeOf<ActualItem>().toEqualTypeOf<ExpectedItem>();
    });

    it("the query should be correct", () => {
      expect(qMultiple.query).toMatchInlineSnapshot(`
        "* {
            _type,
            _type == "variant" => {
                price
              },
            _type == "product" => {
                "slug": slug.current
              },
            _type == "category" => {
                description
              },
            _type == "style" => {
                name
              },
            _type == "product" => {
                name
              }
          }"
      `);
    });
  });

  it("types are correct when the conditions are exhaustive", () => {
    const conditionsExhaustive = getSubquery(q)
      .asType<"product" | "variant">()
      .conditionalByType({
        product: { _type: true, name: true },
        variant: { _type: true, price: true },
      });

    type ActualItem = ExtractConditionalProjectionTypes<
      typeof conditionsExhaustive
    >;
    type ExpectedItem =
      | { _type: "product"; name: string }
      | { _type: "variant"; price: number };

    expectTypeOf<Simplify<ActualItem>>().toEqualTypeOf<ExpectedItem>();
  });

  it("should be able to extract the return types", () => {
    type ConditionalResults = ExtractConditionalProjectionTypes<
      typeof conditionalByType
    >;

    expectTypeOf<ConditionalResults>().toEqualTypeOf<
      | { _type: Exclude<AllDocTypes, "variant" | "product" | "category"> }
      | { _type: "variant"; name: string; price: number }
      | { _type: "product"; name: string; slug: string }
      | { _type: "category"; name: string; slug: string }
    >();
  });

  const qAll = q.star.project((qA) => ({
    ...qA.conditionalByType({
      product: { name: true, slug: "slug.current" },
      variant: { name: true, price: true },
    }),
  }));

  it("a projection should return the correct types", () => {
    type QueryResult = InferResultType<typeof qAll>;

    expectTypeOf<QueryResult>().toEqualTypeOf<
      Array<
        | {
            _type: Exclude<AllDocTypes, "product" | "variant">;
          }
        | {
            _type: "product";
            name: string;
            slug: string;
          }
        | {
            _type: "variant";
            name: string;
            price: number;
          }
      >
    >();
  });

  it("a projection should return the correct query", () => {
    expect(qAll.query).toMatchInlineSnapshot(`
      "* {
          _type,
          _type == "product" => {
              name,
              "slug": slug.current
            },
          _type == "variant" => {
              name,
              price
            }
        }"
    `);
  });

  it("should execute correctly", async () => {
    const res = await executeBuilder(qAll, data);

    expect(res.find((item) => item._type === "category"))
      .toMatchInlineSnapshot(`
      {
        "_type": "category",
      }
    `);
    expect(res.find((item) => item._type === "variant")).toMatchInlineSnapshot(`
      {
        "_type": "variant",
        "name": "Variant 0",
        "price": 0,
      }
    `);
    expect(res.find((item) => item._type === "product")).toMatchInlineSnapshot(
      `
      {
        "_type": "product",
        "name": "Name",
        "slug": "product-slug-0",
      }
    `
    );
  });

  describe("mixed plain projection and parsed conditions", () => {
    const qMixed = q.star.project((qEach) => ({
      ...qEach.conditionalByType({
        // A plain projection, without any validation:
        variant: { name: true, price: true },
        // A projection with validation, which activates the conditional parser:
        product: (qProduct) => ({
          name: qProduct.field("name", z.string()),
          slug: qProduct.field("slug.current", z.string()),
        }),
      }),
    }));

    it("should keep the fields of a plain projection branch", async () => {
      const res = await executeBuilder(qMixed, data);

      expect(res.find((item) => item._type === "variant"))
        .toMatchInlineSnapshot(`
        {
          "_type": "variant",
          "name": "Variant 0",
          "price": 0,
        }
      `);
      expect(res.find((item) => item._type === "product"))
        .toMatchInlineSnapshot(`
        {
          "_type": "product",
          "name": "Name",
          "slug": "product-slug-0",
        }
      `);
      expect(res.find((item) => item._type === "category"))
        .toMatchInlineSnapshot(`
        {
          "_type": "category",
        }
      `);
    });
  });
});
