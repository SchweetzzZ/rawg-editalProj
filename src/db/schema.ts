import { pgTable, uuid, varchar, text, timestamp, integer, vector, index } from "drizzle-orm/pg-core"

export const EMBEDDING_DIMENSIONS = 768

export const document = pgTable("document", {
    id: uuid("id").primaryKey().defaultRandom(),
    title: varchar("title", { length: 255 }).notNull(),
    filename: text("file_name").notNull().unique(),
    createdAt: timestamp("created_at").notNull().defaultNow()
})

export const chunk = pgTable("chunk", {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id").notNull().references(() => document.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    page: integer("page").notNull(),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow()
},
    (t) => [index("chunk_document_id_idx").on(t.documentId)]
)
