---
sidebar_position: 17
---

# Advanced Recipes and Examples

## Content blocks and portable text

Out of the box, GROQD will infer the entire type of content blocks from your schema.

```ts
defineType({
  name: "example",
  type: "document",
  fields: [
    defineField({
      name: "content",
      type: "array",
      of: [
        defineArrayMember({
          type: "block",
        })
      ]
    })
  ]
})
```

```ts
q.fragmentForType<"example">().project({
  content: true
})
```

However, there are plenty of reasons why you would need to use projections and fragments in content block queries.

In the content field above, let's say you added a custom annotation for site links. These links
could point to an internal document or to an external URL.

```ts
defineType({
  name: "example",
  type: "document",
  fields: [
    defineField({
      name: "content",
      type: "array",
      of: [
        defineArrayMember({
          type: "block",
          marks: {
            annotations: [
              {
                type: "object",
                title: "Site link",
                name: "siteLink",
                fields: [
                  defineField({
                    type: "string",
                    name: "type",
                    initialValue: "internal",
                    options: {
                      list: [ "internal", "external" ],
                      layout: "radio",
                    },
                  }),
                  defineField({
                    type: "reference",
                    name: "internal",
                    title: "Link to",
                    to: [
                      { type: "product" },
                      { type: "category" },
                    ],
                    weak: true,
                    options: {
                      disableNew: true,
                    },
                  }),
                  defineField({
                    type: "string",
                    name: "external",
                    title: "URL",
                  }),
                ]
              }
            ]
          }
        })
      ]
    })
  ]
})
```

This means we need our GROQD query to achieve the following:

- Any markDefs that has the type `siteLink`, we need to find if it's an internal link or an external link.
- Internal links should be dereferenced. We need the `slug` and `_type` from that reference.
- External links should be treated as a string.
- Any other markDefs should be treated as normal.
- Assume that validation is in place that makes fields (internal/external) required if the matching type is selected.

We can select handle our `siteLink` annotation with this query builder:

```ts
q.star.filterByType("example").project(sub => ({
  content: sub.field("content[]").project(contentSub => ({
    "...": true,
    markDefs: contentSub.field("markDefs[]").project(markDefsSub => ({
      "...": true,
      ...markDefsSub.conditionalByType({
        siteLink: {
          // A conditional for our two link types
          ...markDefsSub.conditional({
            "type == 'external'": {
              type: z.literal("external"),
              external: z.string() // If type is "external", this shouldn't be null
            },
            "type == 'internal'": {
              type: z.literal("internal"),
              internal: markDefsSub.field("internal").deref().project({
                _type: true,
                slug: q.slug("slug"),
              }) //If type is "internal", this should be null either, and the reference will resolve
            }
          })
        }
      })
    }))
  })),
}));
```

Now, internal links will resolve the reference and give us the `slug` and `_type`.

Given this document:

```json
{
  "_id": "97ee61de-3ead-497c-a80a-167fa24bf8e9",
  "_type": "example",
  "content": [
    {
      "_key": "649949778874",
      "_type": "block",
      "children": [
        {
          "_key": "00a98db57117",
          "_type": "span",
          "marks": [
            "2b0dd2e5c396"
          ],
          "text": "Internal link"
        }
      ],
      "markDefs": [
        {
          "_key": "2b0dd2e5c396",
          "_type": "siteLink",
          "internal": {
            "_ref": "product007",
            "_type": "reference",
            "_weak": true
          },
          "type": "internal"
        }
      ],
      "style": "normal"
    }
  ]
}
```

Our query will return this:

```json
{
  "content": [
    {
      "_key": "649949778874",
      "_type": "block",
      "children": [
        {
          "_key": "00a98db57117",
          "_type": "span",
          "marks": [
            "2b0dd2e5c396"
          ],
          "text": "Internal link"
        }
      ],
      "markDefs": [
        {
          "_key": "2b0dd2e5c396",
          "_type": "siteLink",
          "internal": {
            "_type": "product",
            "slug": "soft-gold-gloves"
          },
          "type": "internal"
        }
      ],
      "style": "normal"
    }
  ]
}
```

The `"...": true` in the `markDefs` ensures that the `_key`, `_type`, and any other known properties will come through. We do not have to explicitly project `_key` and `_type`. If you don't use `"..."` in the `markDefs` projection, then you should select `_key` and `_type`, because they are required for rendering.

### Fragments

We can do the same thing using a fragment. A `siteLink` fragment would look like this:

```ts
const siteLinkFragment = q.fragmentForType<"siteLink">()
  .project(sub => ({
    ...sub.conditional({
      "type == 'external'": {
        type: z.literal("external"),
        external: z.string()
      },
      "type == 'internal'": {
        type: z.literal("internal"),
        internal: sub.field("internal").deref().project({
          _type: true,
          slug: q.slug("slug"),
        })
      }
    })
  }))
```

Our query can use the fragment like this:

```ts
q
  .parameters<{id: string}>()
  .star.filterByType("example")
  .filterRaw("_id == $id")
  .slice(0)
  .project(sub => ({
    content: sub.field("content[]").project(contentSub => ({
      "...": true,
      markDefs: contentSub.field("markDefs[]").project(markDefsSub => ({
        "...": true,
        ...markDefsSub.conditionalByType({
          siteLink: siteLinkFragment
        })
      }))
    })),
  }));
```

And our result, with the same example document, looks exactly the same.