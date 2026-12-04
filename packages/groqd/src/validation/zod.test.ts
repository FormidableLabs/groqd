import { describe, expect, expectTypeOf, it } from "vitest";
import {
  createGroqBuilderLite,
  createGroqBuilderWithZod,
  InferResultItem,
} from "../index";
import { SchemaConfig, z } from "../tests/schemas/nextjs-sanity-fe";
import { mock } from "../tests/mocks/nextjs-sanity-fe-mocks";
import { executeBuilder } from "../tests/mocks/executeQuery";
import { TypeMismatchError } from "../types/type-mismatch-error";
import { SanityContentBlock, SanityContentBlocks } from "./content-blocks";

const q = createGroqBuilderLite<SchemaConfig>({ indent: "" });

const qVariants = q.star.filterByType("variant");

describe("with z", () => {
  describe("simple projections", () => {
    const qWithZod = qVariants.project({
      name: z.string(),
      price: z.number(),
      id: z.string().nullable(),
    });

    it("should infer the right type", () => {
      expectTypeOf<InferResultItem<typeof qWithZod>>().toEqualTypeOf<{
        name: string;
        price: number;
        id: string | null;
      }>();
    });
    it("should execute with valid data", async () => {
      const data = mock.generateSeedData({
        variants: [
          mock.variant({ name: "NAME", price: 999, id: "ID" }),
          mock.variant({ name: "NAME", price: 999, id: undefined }),
        ],
      });

      expect(qWithZod.query).toMatchInlineSnapshot(
        `"*[_type == "variant"] { name, price, id }"`
      );

      expect(await executeBuilder(qWithZod, data)).toMatchInlineSnapshot(`
          [
            {
              "id": "ID",
              "name": "NAME",
              "price": 999,
            },
            {
              "id": null,
              "name": "NAME",
              "price": 999,
            },
          ]
        `);
    });
    it("should throw with invalid data", async () => {
      const data = mock.generateSeedData({
        variants: [
          mock.variant({ name: "NAME", price: undefined, id: "ID" }),
          // @ts-expect-error ---
          mock.variant({ name: undefined, price: 999, id: 999 }),
        ],
      });

      expect(qWithZod.query).toMatchInlineSnapshot(
        `"*[_type == "variant"] { name, price, id }"`
      );

      await expect(() => executeBuilder(qWithZod, data)).rejects
        .toThrowErrorMatchingInlineSnapshot(`
        [ValidationErrors: 3 Parsing Errors:
        result[0].price: Expected number, received null
        result[1].name: Expected string, received null
        result[1].id: Expected string, received number]
      `);
    });
  });

  describe("q.default helper", () => {
    it('should have a type error if z.string().default("") is used', () => {
      // @ts-expect-error --- The parser for the 'id' field expects the wrong input type
      const qErr = qVariants.project({
        id: z.string().default("DEFAULT"),
      });
      expectTypeOf<InferResultItem<typeof qErr>>().toEqualTypeOf<{
        id:
          | string
          | TypeMismatchError<{
              error: `⛔️ The 'id' field has a data type that is not fully compatible with the specified parser ⛔️`;
              expected: string | undefined;
              actual: null;
            }>;
      }>();

      // @ts-expect-error --- The parser for the 'id' field expects the wrong input type
      const qRes = qVariants.project({
        id: z.string(),
      });
      expectTypeOf<InferResultItem<typeof qRes>>().toEqualTypeOf<{
        id:
          | string
          | TypeMismatchError<{
              error: `⛔️ The 'id' field has a data type that is not fully compatible with the specified parser ⛔️`;
              expected: string;
              actual: null;
            }>;
      }>();
    });
    it("infers the correct type", () => {
      const qNormal = qVariants.project({ id: true });
      expectTypeOf<InferResultItem<typeof qNormal>>().toEqualTypeOf<{
        id: string | null;
      }>();

      const query = qVariants.project({
        id: z.default(z.string(), "DEFAULT"),
      });
      expectTypeOf<InferResultItem<typeof query>>().toEqualTypeOf<{
        id: string;
      }>();
    });
  });

  describe("q.slug helper", () => {
    const qVariantSlugs = qVariants.project({
      SLUG: z.slug("slug"),
    });

    it("should have the correct type", () => {
      expectTypeOf<InferResultItem<typeof qVariantSlugs>>().toEqualTypeOf<{
        SLUG: string;
      }>();
    });

    it("should not allow invalid fields to be slugged", () => {
      qVariants.project({
        // @ts-expect-error ---
        name: z.slug("name"),
        // @ts-expect-error ---
        INVALID: z.slug("INVALID"),
      });
    });

    describe("execution", () => {
      const data = mock.generateSeedData({
        variants: [
          mock.variant({ slug: mock.slug({ current: "SLUG_1" }) }),
          mock.variant({ slug: mock.slug({ current: "SLUG_2" }) }),
          mock.variant({ slug: mock.slug({ current: "SLUG_3" }) }),
        ],
      });
      it("should retrieve all slugs", async () => {
        const result = await executeBuilder(qVariantSlugs, data);

        expect(result).toEqual([
          { SLUG: "SLUG_1" },
          { SLUG: "SLUG_2" },
          { SLUG: "SLUG_3" },
        ]);
      });
      it("should have errors for missing / invalid slugs", async () => {
        const data = mock.generateSeedData({
          variants: [
            // @ts-expect-error ---
            mock.variant({ slug: mock.slug({ current: 123 }) }),
            // @ts-expect-error ---
            mock.variant({ slug: mock.slug({ current: undefined }) }),
            mock.variant({ slug: undefined }),
            mock.variant({}),
          ],
        });

        await expect(() => executeBuilder(qVariantSlugs, data)).rejects
          .toThrowErrorMatchingInlineSnapshot(`
          [ValidationErrors: 3 Parsing Errors:
          result[0].SLUG: Expected string, received number
          result[1].SLUG: Expected string, received null
          result[2].SLUG: Expected string, received null]
        `);
      });
    });
  });

  describe("z input widening", () => {
    it("should complain if the parser's input is narrower than the input", () => {
      // First, show that `id` is optional/nullable
      const qResultNormal = qVariants.project({ id: true });
      expectTypeOf<InferResultItem<typeof qResultNormal>>().toEqualTypeOf<{
        id: string | null;
      }>();

      // Now, let's pick `id` with a too-narrow parser:
      // @ts-expect-error ---
      const qResult = qVariants.project({ id: z.string() });
      // Ensure we return an error result:
      expectTypeOf<InferResultItem<typeof qResult>>().toEqualTypeOf<{
        id:
          | string
          | TypeMismatchError<{
              error: `⛔️ The 'id' field has a data type that is not fully compatible with the specified parser ⛔️`;
              expected: string;
              actual: null;
            }>;
      }>();
    });
    it("shouldn't complain if the parser's input is wider than the input", () => {
      // First, show that `name` is a required string:
      const qName = qVariants.project({ name: true });
      expectTypeOf<InferResultItem<typeof qName>>().toEqualTypeOf<{
        name: string;
      }>();

      // Now let's use a parser that allows for string | null:
      const qWideParser = qVariants.project({
        name: z.string().nullable(),
      });
      expectTypeOf<InferResultItem<typeof qWideParser>>().toEqualTypeOf<{
        name: string | null;
      }>();
    });
  });

  describe("contentBlock helpers", () => {
    const qWithZod = createGroqBuilderWithZod<SchemaConfig>({ indent: "" });

    it("should parse each item in the block array as a content block", () => {
      const result = q.star.filterByType("product").project((sub) => ({
        description: sub.field(
          "description[]",
          qWithZod.contentBlocks().nullable()
        ),
      }));
      type Result = InferResultItem<typeof result>;
      type Blocks = Result["description"];
      expectTypeOf<Blocks>().toEqualTypeOf<null | SanityContentBlocks>();
    });

    it("should parse each item in the block array as a content block even with markDefs", () => {
      const result = q.star.filterByType("product").project((sub) => ({
        withCustomMarkDefs: sub.field(
          "withCustomMarkDefs[]",
          qWithZod.contentBlocks().nullable()
        ),
      }));
      type Result = InferResultItem<typeof result>;
      type Blocks = Result["withCustomMarkDefs"];
      expectTypeOf<Blocks>().toEqualTypeOf<null | Array<SanityContentBlock>>();
    });

    it("should accept a parser for custom markDefs", () => {
      const result = q.star.filterByType("product").project((sub) => ({
        withCustomMarkDefs: sub.field(
          "withCustomMarkDefs[]",
          qWithZod
            .contentBlocks({
              markDefs: z.union([
                z.object({
                  _type: z.literal("customMark"),
                  _key: z.string(),
                  options: z.union([z.literal("yes"), z.literal("no")]),
                }),
                z.object({
                  _key: z.string(),
                  _type: z.literal("siteLink"),
                  type: z
                    .union([
                      z.literal("internal"),
                      z.literal("external"),
                      z.literal("static"),
                    ])
                    .optional(),
                }),
              ]),
            })
            .nullable()
        ),
      }));
      type Result = InferResultItem<typeof result>;
      type Blocks = Result["withCustomMarkDefs"];
      expectTypeOf<Blocks>().toEqualTypeOf<null | Array<
        SanityContentBlock<
          | {
              _type: "customMark";
              _key: string;
              options: "yes" | "no";
            }
          | {
              _type: "siteLink";
              _key: string;
              type?: "internal" | "external" | "static";
            }
        >
      >>();
    });

    it("should be usable with conditionals and ellipsis to parse custom blocks and markDefs", () => {
      const builder = qWithZod.star.filterByType("product").project((sub) => ({
        portableText: sub
          .field("withExtraBlocks[]")
          .project((desc) => ({
            ...desc.conditionalByType({
              block: {
                "...": qWithZod.contentBlock({
                  markDefs: qWithZod.union([
                    qWithZod.object({
                      _type: qWithZod.literal("customMark"),
                      _key: qWithZod.string(),
                      options: qWithZod.union([
                        qWithZod.literal("yes"),
                        qWithZod.literal("no"),
                      ]),
                    }),
                    qWithZod.object({
                      _key: qWithZod.string(),
                      _type: qWithZod.literal("siteLink"),
                      type: qWithZod.union([
                        qWithZod.literal("internal"),
                        qWithZod.literal("external"),
                        qWithZod.literal("static"),
                      ]),
                    }),
                  ]),
                }),
              },
              superImage: qWithZod
                .fragmentForType<"superImage">()
                .project((sub) => ({
                  url: sub.field("image.asset").deref().field("url"),
                  alt: true,
                  caption: true,
                })),
            }),
          }))
          .nullable(true),
      }));

      type Blocks = InferResultItem<typeof builder>["portableText"];

      type Expected = Array<
        | SanityContentBlock<
            | {
                _key: string;
                _type: "customMark";
                options: "yes" | "no";
              }
            | {
                _key: string;
                _type: "siteLink";
                type: "internal" | "external" | "static";
              }
          >
        | {
            _type: "superImage";
            url: string | null;
            alt: string;
            caption: string | null;
          }
      > | null;

      expectTypeOf<Blocks>().toMatchTypeOf<Expected>();
    });

    it.skip("should accept custom markDefs with a projection fragment", () => {
      // const result = qWithZod.star.filterByType("product").project((sub) => ({
      //   portableText: sub.field(
      //     "withCustomMarkDefs[]",
      //     qWithZod
      //       .contentBlocks({
      //         markDefs: qWithZod.fragmentForType<"customMark">().project({
      //           _key: qWithZod.raw("_key", qWithZod.string()),
      //           _type: true,
      //           options: true,
      //         }),
      //       })
      //       .nullable()
      //   ),
      // }));
      //
      // type Result = InferResultItem<typeof result>;
      // type Blocks = NonNullable<Result["portableText"]>;
      // type MarkDefs = NonNullable<Blocks[number]["markDefs"]>;
      // expectTypeOf<MarkDefs>().toEqualTypeOf<
      //   Array<{
      //     _type: string;
      //     _key: string;
      //     options: "yes" | "no";
      //   }>
      // >();
    });
  });
});
