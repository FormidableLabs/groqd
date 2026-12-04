import type { SanitySchema, SchemaConfig } from "../tests/schemas/nextjs-sanity-fe";
import type { Expressions } from "../types/groq-expressions";
import { contentBlocks } from "./content-blocks";
import type { InferParserInput } from "../types/parser-types";

type Product = SanitySchema.Product;
type Incoming = Expressions.FieldValue<Product, SchemaConfig, "customPortableText[]">;
type PInput = InferParserInput<ReturnType<typeof contentBlocks>>;
type PInputNull = InferParserInput<ReturnType<ReturnType<typeof contentBlocks>["nullable"]>>;

type BlockItem = NonNullable<Incoming>[number];
type BlockInput = PInput extends readonly (infer E)[] ? E : PInput extends (infer E)[] ? E : never;

type Assert<T extends true> = T;
type _incomingExtendsParser = Assert<Incoming extends PInputNull ? true : false>;
type _itemExtendsBlock = Assert<BlockItem extends BlockInput ? true : false>;

// eslint-disable-next-line @typescript-eslint/no-unused-vars

type Item = NonNullable<Incoming>[number];
type BlockOnly = Extract<Item, { _type: "block" }>;
type SuperOnly = Extract<Item, { _type: "superImage" }>;
type Mark = NonNullable<BlockOnly["markDefs"]>[number];
type MarkDefIn = NonNullable<BlockInput extends { markDefs?: (infer M)[] } ? M : never>;
type _super = Assert<SuperOnly extends BlockInput ? true : false>;
type _block = Assert<BlockOnly extends BlockInput ? true : false>;
type _markUnion = Assert<Mark extends MarkDefIn ? true : false>;
type _markBase = Assert<Mark extends { _type: string; _key: string } ? true : false>;
const _u2: [_super, _block, _markUnion, _markBase] = [true, true, true, true];

const _unused: [_incomingExtendsParser, _itemExtendsBlock] = [true, true];
type _undef = Assert<undefined extends PInputNull ? true : false>;
type _incomingU = Assert<Incoming extends (PInputNull | undefined) ? true : false>;
const _u3: [_undef, _incomingU] = [true, true];

import type { Simplify } from "../types/utils";
type IncomingBare = Simplify<Incoming>;
type _hasUndefined = [undefined] extends [IncomingBare] ? true : false;
type _hasNull = [null] extends [IncomingBare] ? true : false;
type _incU = undefined extends Incoming ? true : false;
type _incN = null extends Incoming ? true : false;
