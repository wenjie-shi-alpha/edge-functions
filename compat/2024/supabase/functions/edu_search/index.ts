import { serve } from '../_shared/gateway.ts';
import { searchParams, InputError } from '../_shared/request.ts';

import { defaultProvider } from '@aws-sdk/credential-provider-node';
import { OpenAIEmbeddings } from '@langchain/openai';
import { Client } from '@opensearch-project/opensearch';
import { AwsSigv4Signer } from '@opensearch-project/opensearch/aws';
import { Pinecone } from '@pinecone-database/pinecone';
import generateQuery from '../_shared/generate_query.ts';
import logInsert from '../_shared/supabase_function_log.ts';

const openai_api_key = Deno.env.get('OPENAI_API_KEY') ?? '';
const openai_embedding_model = Deno.env.get('OPENAI_EMBEDDING_MODEL') || 'text-embedding-3-small';

const pinecone_api_key = Deno.env.get('PINECONE_API_KEY_US_EAST_1') ?? '';
const pinecone_index_name = Deno.env.get('PINECONE_INDEX_NAME') ?? '';
const pinecone_namespace_edu = Deno.env.get('PINECONE_NAMESPACE_EDU') ?? '';

const opensearch_region = Deno.env.get('OPENSEARCH_REGION') ?? '';
const opensearch_domain = Deno.env.get('OPENSEARCH_DOMAIN') ?? '';
const opensearch_index_name = Deno.env.get('OPENSEARCH_EDU_INDEX_NAME') ?? '';

const openaiClient = new OpenAIEmbeddings({
  apiKey: openai_api_key,
  model: openai_embedding_model,
});

const pc = new Pinecone({ apiKey: pinecone_api_key });
const index = pc.index(pinecone_index_name);

const opensearchClient = new Client({
  ...AwsSigv4Signer({
    region: opensearch_region,
    service: 'aoss',

    getCredentials: () => {
      const credentialsProvider = defaultProvider();
      return credentialsProvider();
    },
  }),
  node: opensearch_domain,
});

type FilterType = { course: string[] } | Record<string | number | symbol, never>;
type PCFilter = {
  $or: { course: string }[];
};

function filterToPCQuery(filter: FilterType): PCFilter {
  const { course } = filter;
  const andConditions = course.map((c) => ({ course: c }));

  return { $or: andConditions };
}

function getIdRange(id: string, extK: number): Set<string> {
  const idRange = new Set<string>();
  const match = id.match(/_(\d+)$/);
  if (match) {
    const baseId = parseInt(match[1], 10);
    for (let i = Math.max(0, baseId - extK); i <= baseId + extK; i++) {
      idRange.add(`${id.substring(0, id.lastIndexOf('_') + 1)}${i}`);
    }
  }
  return idRange;
}

interface Document {
  sort_id: number;
  id: string;
  name: string;
  chapter_number: number;
  course: string;
  text: string;
}

const search = async (
  semantic_query: string,
  full_text_query: string[],
  topK: number,
  extK: number,
  filter?: FilterType,
) => {

  const searchVector = await openaiClient.embedQuery(semantic_query);

  const body = {
    query: filter
      ? {
          bool: {
            should: full_text_query.map((query) => ({
              match: { text: query },
            })),
            minimum_should_match: 1,
            filter: [{ terms: filter }],
          },
        }
      : {
          bool: {
            should: full_text_query.map((query) => ({
              match: { text: query },
            })),
            minimum_should_match: 1,
          },
        },
    size: topK,
  };

  interface QueryOptions {
    vector: number[];
    topK: number;
    includeMetadata: boolean;
    includeValues: boolean;
    filter?: PCFilter;
  }

  const queryOptions: QueryOptions = {
    vector: searchVector,
    topK: topK,
    includeMetadata: true,
    includeValues: false,
  };

  if (filter) {
    queryOptions.filter = filterToPCQuery(filter);
  }

  const [pineconeResponse, fulltextResponse] = await Promise.all([
    index.namespace(pinecone_namespace_edu).query(queryOptions),
    opensearchClient.search({
      index: opensearch_index_name,
      body: body,
    }),
  ]);

  // if (!pineconeResponse) {
  //   console.error("Pinecone query response is empty.");
  // }

  // if (!pineconeResponse || !fulltextResponse) {
  //   throw new Error("One or both of the search queries failed");
  // }

  const id_set = new Set();
  const unique_docs = [];

  for (const doc of pineconeResponse.matches) {
    const id = doc.id;

    id_set.add(id);
    if (doc.metadata) {
      unique_docs.push({
        sort_id: parseInt(doc.id.match(/_(\d+)$/)?.[1] ?? '0', 10),
        id: doc.metadata.rec_id,
        course: doc.metadata.course,
        name: doc.metadata.name,
        chapter_number: doc.metadata.chapter_number,
        text: doc.metadata.text,
      });
    }
  }

  for (const doc of fulltextResponse.body.hits.hits) {
    const id = doc._id;

    if (!id_set.has(id)) {
      id_set.add(id);
      unique_docs.push({
        sort_id: parseInt(doc._id.match(/_(\d+)$/)?.[1] ?? '0', 10),
        id: doc._source.rec_id,
        course: doc._source.course,
        name: doc._source.name,
        chapter_number: doc._source.chapter_number,
        text: doc._source.text,
      });
    }
  }

  if (extK > 0) {
    const extend_ids = new Set();
    for (const id of id_set) {
      const idRange = getIdRange(id as string, extK);
      for (const id of idRange) {
        extend_ids.add(id);
      }
    }

    for (const id of id_set) {
      extend_ids.delete(id);
    }

    const extFulltextResponse = await opensearchClient.mget({
      index: opensearch_index_name,
      body: {
        ids: [...extend_ids],
      },
    });

    const filteredResponse = extFulltextResponse.body.docs.filter(
      (doc: { found: boolean }) => doc.found,
    );

    for (const doc of filteredResponse) {
      unique_docs.push({
        sort_id: parseInt(doc._id.match(/_(\d+)$/)?.[1] ?? '0', 10),
        id: doc._source.rec_id,
        course: doc._source.course,
        name: doc._source.name,
        chapter_number: doc._source.chapter_number,
        text: doc._source.text,
      });
    }
  }

  unique_docs.sort((a, b) => {
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return a.sort_id - b.sort_id;
  });

  const combinedDocs: Document[] = [];
  let currentGroup: Document[] = [];
  let currentId: string | null = null;

  for (const doc of unique_docs) {
    if (doc.id !== currentId) {
      if (currentGroup.length > 0) {
        // Combine texts for the current group
        const combinedText = currentGroup.map((doc) => doc.text).join('\n');
        combinedDocs.push({
          ...currentGroup[0],
          text: combinedText,
        });
      }
      currentGroup = [doc];
      currentId = doc.id;
    } else {
      currentGroup.push(doc);
    }
  }

  // Handle the last group
  if (currentGroup.length > 0) {
    const combinedText = currentGroup.map((doc) => doc.text).join('\n');
    combinedDocs.push({
      ...currentGroup[0],
      text: combinedText,
    });
  }

  const docList = combinedDocs.map((doc) => {
    const course = doc.course;
    const name = doc.name;
    const chapter_number = doc.chapter_number;
    const source_entry = `${course}: **${name} (Ch. ${chapter_number})**.`;
    return { content: doc.text, source: source_entry };
  });

  return docList;
};

serve(async (body, email) => {
  const { query, filter, topK, extK } = searchParams(body);
  if (filter && Object.keys(filter).some(name => name !== 'course')) {
    throw new InputError('Only course is supported for education search');
  }
  const selected = filter ? { course: filter.course } : undefined;
  logInsert(email, Date.now(), 'edu_search', topK, extK);
  const res = await generateQuery(query);
  const terms = [
    ...res.fulltext_query_chi_sim,
    ...res.fulltext_query_eng,
  ];
  return await search(
    res.semantic_query,
    [...new Set(terms.map(t => t.trim()).filter(Boolean))],
    topK,
    extK,
    selected,
  );
});
