import { serve } from '../_shared/gateway.ts';
import { partition, count, textField } from '../_shared/request.ts';

import { BigQuery } from '@google-cloud/bigquery';

const bigquery_credentials = JSON.parse(atob(Deno.env.get('BIGQUERY_KEY') ?? ''));

const events = new BigQuery({ credentials: bigquery_credentials });

serve(async (body) => {
  const date = partition(body.date);
  const query = textField(body.query, 'query', 256);
  const limit = count(body.maxResults, 5, 1, 100);
  const [rows] = await events.query({
    location: 'US',
    useLegacySql: false,
    query: [
      'SELECT GLOBALEVENTID, SQLDATE, Actor1Name, Actor2Name, SOURCEURL',
      'FROM `gdelt-bq.gdeltv2.events_partitioned`',
      'WHERE _PARTITIONTIME = TIMESTAMP(@day)',
      'AND (STRPOS(LOWER(IFNULL(Actor1Name, "")), LOWER(@term)) > 0',
      'OR STRPOS(LOWER(IFNULL(Actor2Name, "")), LOWER(@term)) > 0)',
      'ORDER BY GLOBALEVENTID DESC',
      'LIMIT @limit',
    ].join(' '),
    params: { day: date, term: query, limit },
  });
  return rows;
});
