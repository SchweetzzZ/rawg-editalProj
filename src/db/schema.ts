import { pgTable, uuid, varchar, text, timestamp, integer, vector, index, customType } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const EMBEDDING_DIMENSIONS = 768

const tsvector = customType<{ data: string }>({
    dataType() {
        return "tsvector"
    }
})
export const document = pgTable('document', {
    id: uuid('id').primaryKey().defaultRandom(),
    title: varchar('title', { length: 255 }).notNull(),
    filename: text('file_name').notNull().unique(),
    orgao: varchar("orgao", { length: 255 }),
    ano: integer("ano"),
    editalNumero: varchar("edital_numero", { length: 255 }),
    contentHash: varchar("content_hash", { length: 255 }),
    createdAt: timestamp('created_at').notNull().defaultNow()
})

export const chunk = pgTable('chunk', {
    id: uuid('id').primaryKey().defaultRandom(),
    documentId: uuid('document_id').notNull().references(() => document.id, { onDelete: "cascade" }),
    chunkIndex: integer('chunk_index').notNull(),
    page: integer("page").notNull(),
    content: text("content").notNull(),
    sectionTitle: text("section_title"),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }).notNull(),
    searchVector: tsvector("search_vector").generatedAlwaysAs(
        sql`setweight(to_tsvector('portuguese', coalesce(section_title, '')), 'A') || setweight(to_tsvector('portuguese', content), 'B')`
    ),
    createdAt: timestamp("created_at").notNull().defaultNow()
},
    (t) => [
        index("chunk_document_id_idx").on(t.documentId),
        index("chunk_search_vector_idx").using("gin", t.searchVector),
    ]

)