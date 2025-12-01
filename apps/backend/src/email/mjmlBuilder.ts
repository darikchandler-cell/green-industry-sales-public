/**
 * MJML Email Builder
 * 
 * Converts MJML templates to HTML for email sending
 */

import mjml2html from 'mjml';

export interface StoreInfo {
  code: string;
  name: string;
  platform: string;
  url?: string;
}

/**
 * Convert MJML to HTML
 */
export function mjmlToHtml(mjml: string): string {
  const { html, errors } = mjml2html(mjml, {
    validationLevel: 'soft',
    minify: false,
  });

  if (errors && errors.length > 0) {
    console.warn('MJML conversion warnings:', errors);
  }

  return html;
}

/**
 * Build store URLs footer section
 */
export function buildStoreUrlsFooter(stores: StoreInfo[]): string {
  if (stores.length === 0) {
    return '';
  }

  const storeLinks = stores
    .filter(s => s.url)
    .map(store => {
      const displayName = `${store.name} (${store.platform})`;
      return `<mj-text align="left" padding="5px 0" font-size="13px" color="#94a3b8">
        <a href="${store.url}" style="color: #3b82f6; text-decoration: none;">${displayName}</a>
      </mj-text>`;
    })
    .join('');

  if (!storeLinks) {
    return '';
  }

  return `
    <mj-section background-color="#1e293b" padding="20px">
      <mj-column>
        <mj-text align="left" font-size="14px" font-weight="600" color="#f1f5f9" padding-bottom="10px">
          Store Sources
        </mj-text>
        ${storeLinks}
      </mj-column>
    </mj-section>
  `;
}

