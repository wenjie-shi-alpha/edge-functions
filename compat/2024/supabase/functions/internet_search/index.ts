import { serve } from '../_shared/gateway.ts';
import { count, textField } from '../_shared/request.ts';

import { search as DDGSearch, SafeSearchType } from 'duck-duck-scrape';
import logInsert from '../_shared/supabase_function_log.ts';

const search = async (query: string, maxResults: number = 3) => {
  try {
    const searchResults = await DDGSearch(
      query,
      {
        safeSearch: SafeSearchType.STRICT,
      },
      {
        // Temporary mitigation for DDG anomaly detection (see Snazzah/duck-duck-scrape#140)
        uri_modifier: (rawUrl: string) => {
          try {
            const url = new URL(rawUrl);
            url.searchParams.delete('ss_mkt');
            return url.toString();
          } catch {
            return rawUrl;
          }
        },
      },
    );

    if (Array.isArray(searchResults.results)) {
      const results = searchResults.results.slice(0, maxResults);
      const markdownList = results.map((item) => {
        const content = item.description;
        const source = `![icon](${item.icon})${item.title} [(${item.hostname})](${item.url})`;
        return { content, source };
      });
      return markdownList;
    } else {
      return [];
    }
  } catch (error) {
    console.error('Search error:', error);
    return [];
  }
};

serve(async (body, email) => {
  const query = textField(body.query, 'query');
  const limit = count(body.maxResults, 5, 1, 50);
  logInsert(email, Date.now(), 'internet_search', limit);
  return await search(query, limit);
});
