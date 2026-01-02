"use strict";
/**
 * Geographic Data Normalization Utilities
 * Normalizes country and state names to consistent ISO codes for proper aggregation
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.COUNTRY_DISPLAY_NAMES = void 0;
exports.normalizeCountry = normalizeCountry;
exports.normalizeState = normalizeState;
exports.getCountryDisplayName = getCountryDisplayName;
// Valid ISO 3166-1 alpha-2 country codes (most common ones)
var VALID_COUNTRY_CODES = new Set([
    'US', 'CA', 'GB', 'AU', 'DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'CH', 'AT', 'SE', 'NO', 'DK', 'FI',
    'IE', 'PT', 'PL', 'CZ', 'HU', 'GR', 'RO', 'BG', 'HR', 'SK', 'SI', 'EE', 'LV', 'LT', 'RU', 'UA',
    'JP', 'CN', 'KR', 'IN', 'BR', 'MX', 'AR', 'CL', 'CO', 'PE', 'NZ', 'ZA', 'NG', 'KE', 'EG', 'MA',
    'IL', 'SA', 'AE', 'SG', 'MY', 'TH', 'VN', 'PH', 'ID', 'TW', 'HK', 'PR', 'JM', 'BS', 'BB', 'TT',
]);
// Country name to ISO code mappings
var COUNTRY_NAME_MAP = {
    'UNITED STATES': 'US',
    'UNITED STATES OF AMERICA': 'US',
    'USA': 'US',
    'U.S.A.': 'US',
    'U.S.A': 'US',
    'U.S.': 'US',
    'U.S': 'US',
    'AMERICA': 'US',
    'US': 'US',
    'UN': 'US', // Common data error - UN is not a country, likely meant US
    'UNITED KINGDOM': 'GB',
    'UK': 'GB',
    'GREAT BRITAIN': 'GB',
    'BRITAIN': 'GB',
    'ENGLAND': 'GB',
    'SCOTLAND': 'GB',
    'WALES': 'GB',
    'NORTHERN IRELAND': 'GB',
    'CANADA': 'CA',
    'AUSTRALIA': 'AU',
    'GERMANY': 'DE',
    'DEUTSCHLAND': 'DE',
    'FRANCE': 'FR',
    'SPAIN': 'ES',
    'ESPAÑA': 'ES',
    'ITALY': 'IT',
    'ITALIA': 'IT',
    'NETHERLANDS': 'NL',
    'HOLLAND': 'NL',
    'THE NETHERLANDS': 'NL',
    'BELGIUM': 'BE',
    'SWITZERLAND': 'CH',
    'AUSTRIA': 'AT',
    'SWEDEN': 'SE',
    'NORWAY': 'NO',
    'DENMARK': 'DK',
    'FINLAND': 'FI',
    'IRELAND': 'IE',
    'REPUBLIC OF IRELAND': 'IE',
    'PORTUGAL': 'PT',
    'POLAND': 'PL',
    'CZECH REPUBLIC': 'CZ',
    'CZECHIA': 'CZ',
    'HUNGARY': 'HU',
    'GREECE': 'GR',
    'ROMANIA': 'RO',
    'BULGARIA': 'BG',
    'CROATIA': 'HR',
    'SLOVAKIA': 'SK',
    'SLOVENIA': 'SI',
    'ESTONIA': 'EE',
    'LATVIA': 'LV',
    'LITHUANIA': 'LT',
    'RUSSIA': 'RU',
    'RUSSIAN FEDERATION': 'RU',
    'UKRAINE': 'UA',
    'JAPAN': 'JP',
    'CHINA': 'CN',
    'SOUTH KOREA': 'KR',
    'KOREA': 'KR',
    'REPUBLIC OF KOREA': 'KR',
    'INDIA': 'IN',
    'BRAZIL': 'BR',
    'BRASIL': 'BR',
    'MEXICO': 'MX',
    'MÉXICO': 'MX',
    'ARGENTINA': 'AR',
    'CHILE': 'CL',
    'COLOMBIA': 'CO',
    'PERU': 'PE',
    'PERÚ': 'PE',
    'NEW ZEALAND': 'NZ',
    'SOUTH AFRICA': 'ZA',
    'NIGERIA': 'NG',
    'KENYA': 'KE',
    'EGYPT': 'EG',
    'MOROCCO': 'MA',
    'ISRAEL': 'IL',
    'SAUDI ARABIA': 'SA',
    'UAE': 'AE',
    'UNITED ARAB EMIRATES': 'AE',
    'SINGAPORE': 'SG',
    'MALAYSIA': 'MY',
    'THAILAND': 'TH',
    'VIETNAM': 'VN',
    'VIET NAM': 'VN',
    'PHILIPPINES': 'PH',
    'INDONESIA': 'ID',
    'TAIWAN': 'TW',
    'HONG KONG': 'HK',
    'PUERTO RICO': 'PR',
    'JAMAICA': 'JM',
    'BAHAMAS': 'BS',
    'THE BAHAMAS': 'BS',
    'BARBADOS': 'BB',
    'TRINIDAD AND TOBAGO': 'TT',
};
// US State abbreviation to full name (for display) and vice versa
var US_STATE_CODES = {
    'ALABAMA': 'AL', 'AL': 'AL',
    'ALASKA': 'AK', 'AK': 'AK',
    'ARIZONA': 'AZ', 'AZ': 'AZ',
    'ARKANSAS': 'AR', 'AR': 'AR',
    'CALIFORNIA': 'CA', 'CA': 'CA',
    'COLORADO': 'CO', 'CO': 'CO',
    'CONNECTICUT': 'CT', 'CT': 'CT',
    'DELAWARE': 'DE', 'DE': 'DE',
    'FLORIDA': 'FL', 'FL': 'FL',
    'GEORGIA': 'GA', 'GA': 'GA',
    'HAWAII': 'HI', 'HI': 'HI',
    'IDAHO': 'ID', 'ID': 'ID',
    'ILLINOIS': 'IL', 'IL': 'IL',
    'INDIANA': 'IN', 'IN': 'IN',
    'IOWA': 'IA', 'IA': 'IA',
    'KANSAS': 'KS', 'KS': 'KS',
    'KENTUCKY': 'KY', 'KY': 'KY',
    'LOUISIANA': 'LA', 'LA': 'LA',
    'MAINE': 'ME', 'ME': 'ME',
    'MARYLAND': 'MD', 'MD': 'MD',
    'MASSACHUSETTS': 'MA', 'MA': 'MA',
    'MICHIGAN': 'MI', 'MI': 'MI',
    'MINNESOTA': 'MN', 'MN': 'MN',
    'MISSISSIPPI': 'MS', 'MS': 'MS',
    'MISSOURI': 'MO', 'MO': 'MO',
    'MONTANA': 'MT', 'MT': 'MT',
    'NEBRASKA': 'NE', 'NE': 'NE',
    'NEVADA': 'NV', 'NV': 'NV',
    'NEW HAMPSHIRE': 'NH', 'NH': 'NH',
    'NEW JERSEY': 'NJ', 'NJ': 'NJ',
    'NEW MEXICO': 'NM', 'NM': 'NM',
    'NEW YORK': 'NY', 'NY': 'NY',
    'NORTH CAROLINA': 'NC', 'NC': 'NC',
    'NORTH DAKOTA': 'ND', 'ND': 'ND',
    'OHIO': 'OH', 'OH': 'OH',
    'OKLAHOMA': 'OK', 'OK': 'OK',
    'OREGON': 'OR', 'OR': 'OR',
    'PENNSYLVANIA': 'PA', 'PA': 'PA',
    'RHODE ISLAND': 'RI', 'RI': 'RI',
    'SOUTH CAROLINA': 'SC', 'SC': 'SC',
    'SOUTH DAKOTA': 'SD', 'SD': 'SD',
    'TENNESSEE': 'TN', 'TN': 'TN',
    'TEXAS': 'TX', 'TX': 'TX',
    'UTAH': 'UT', 'UT': 'UT',
    'VERMONT': 'VT', 'VT': 'VT',
    'VIRGINIA': 'VA', 'VA': 'VA',
    'WASHINGTON': 'WA', 'WA': 'WA',
    'WEST VIRGINIA': 'WV', 'WV': 'WV',
    'WISCONSIN': 'WI', 'WI': 'WI',
    'WYOMING': 'WY', 'WY': 'WY',
    'DISTRICT OF COLUMBIA': 'DC', 'DC': 'DC', 'D.C.': 'DC', 'WASHINGTON DC': 'DC', 'WASHINGTON D.C.': 'DC',
    // US Territories
    'PUERTO RICO': 'PR', 'PR': 'PR',
    'GUAM': 'GU', 'GU': 'GU',
    'VIRGIN ISLANDS': 'VI', 'VI': 'VI', 'US VIRGIN ISLANDS': 'VI',
    'AMERICAN SAMOA': 'AS', 'AS': 'AS',
    'NORTHERN MARIANA ISLANDS': 'MP', 'MP': 'MP',
};
// Canadian province codes
var CA_PROVINCE_CODES = {
    'ALBERTA': 'AB', 'AB': 'AB',
    'BRITISH COLUMBIA': 'BC', 'BC': 'BC',
    'MANITOBA': 'MB', 'MB': 'MB',
    'NEW BRUNSWICK': 'NB', 'NB': 'NB',
    'NEWFOUNDLAND AND LABRADOR': 'NL', 'NL': 'NL', 'NEWFOUNDLAND': 'NL',
    'NOVA SCOTIA': 'NS', 'NS': 'NS',
    'ONTARIO': 'ON', 'ON': 'ON',
    'PRINCE EDWARD ISLAND': 'PE', 'PE': 'PE', 'PEI': 'PE',
    'QUEBEC': 'QC', 'QC': 'QC', 'QUÉBEC': 'QC',
    'SASKATCHEWAN': 'SK', 'SK': 'SK',
    'NORTHWEST TERRITORIES': 'NT', 'NT': 'NT',
    'NUNAVUT': 'NU', 'NU': 'NU',
    'YUKON': 'YT', 'YT': 'YT',
};
// Australian state codes
var AU_STATE_CODES = {
    'NEW SOUTH WALES': 'NSW', 'NSW': 'NSW',
    'VICTORIA': 'VIC', 'VIC': 'VIC',
    'QUEENSLAND': 'QLD', 'QLD': 'QLD',
    'SOUTH AUSTRALIA': 'SA', 'SA': 'SA',
    'WESTERN AUSTRALIA': 'WA', 'WA': 'WA',
    'TASMANIA': 'TAS', 'TAS': 'TAS',
    'NORTHERN TERRITORY': 'NT', 'NT': 'NT',
    'AUSTRALIAN CAPITAL TERRITORY': 'ACT', 'ACT': 'ACT',
};
// Country code to display name mapping
exports.COUNTRY_DISPLAY_NAMES = {
    'US': 'United States',
    'CA': 'Canada',
    'GB': 'United Kingdom',
    'AU': 'Australia',
    'DE': 'Germany',
    'FR': 'France',
    'ES': 'Spain',
    'IT': 'Italy',
    'NL': 'Netherlands',
    'BE': 'Belgium',
    'CH': 'Switzerland',
    'AT': 'Austria',
    'SE': 'Sweden',
    'NO': 'Norway',
    'DK': 'Denmark',
    'FI': 'Finland',
    'IE': 'Ireland',
    'PT': 'Portugal',
    'PL': 'Poland',
    'CZ': 'Czech Republic',
    'HU': 'Hungary',
    'GR': 'Greece',
    'RO': 'Romania',
    'BG': 'Bulgaria',
    'HR': 'Croatia',
    'SK': 'Slovakia',
    'SI': 'Slovenia',
    'EE': 'Estonia',
    'LV': 'Latvia',
    'LT': 'Lithuania',
    'RU': 'Russia',
    'UA': 'Ukraine',
    'JP': 'Japan',
    'CN': 'China',
    'KR': 'South Korea',
    'IN': 'India',
    'BR': 'Brazil',
    'MX': 'Mexico',
    'AR': 'Argentina',
    'CL': 'Chile',
    'CO': 'Colombia',
    'PE': 'Peru',
    'NZ': 'New Zealand',
    'ZA': 'South Africa',
    'NG': 'Nigeria',
    'KE': 'Kenya',
    'EG': 'Egypt',
    'MA': 'Morocco',
    'IL': 'Israel',
    'SA': 'Saudi Arabia',
    'AE': 'United Arab Emirates',
    'SG': 'Singapore',
    'MY': 'Malaysia',
    'TH': 'Thailand',
    'VN': 'Vietnam',
    'PH': 'Philippines',
    'ID': 'Indonesia',
    'TW': 'Taiwan',
    'HK': 'Hong Kong',
    'PR': 'Puerto Rico',
    'JM': 'Jamaica',
    'BS': 'Bahamas',
    'BB': 'Barbados',
    'TT': 'Trinidad and Tobago',
};
/**
 * Normalize a country name/code to its ISO 3166-1 alpha-2 code
 * Handles variations like "US", "USA", "United States", "United States of America"
 * @param country - The country name or code to normalize
 * @returns The normalized ISO code or 'Unknown' if cannot be determined
 */
function normalizeCountry(country) {
    if (!country || typeof country !== 'string') {
        return 'Unknown';
    }
    var normalized = country.trim().toUpperCase();
    if (!normalized) {
        return 'Unknown';
    }
    // Check direct mapping first
    if (COUNTRY_NAME_MAP[normalized]) {
        return COUNTRY_NAME_MAP[normalized];
    }
    // If already a valid 2-letter code, return it
    if (normalized.length === 2 && VALID_COUNTRY_CODES.has(normalized)) {
        return normalized;
    }
    // Handle variations with "united" and "states"
    if (normalized.includes('UNITED') && normalized.includes('STATE')) {
        return 'US';
    }
    // Handle "UK" variations
    if (normalized.includes('UNITED') && normalized.includes('KINGDOM')) {
        return 'GB';
    }
    // Return as-is if 2 characters (might be a less common country code)
    if (normalized.length === 2) {
        return normalized;
    }
    // Return 'Unknown' for unrecognized values
    return 'Unknown';
}
/**
 * Normalize a state/province name to its standard abbreviation
 * @param state - The state/province name or code
 * @param countryCode - The ISO country code (used to pick correct state system)
 * @returns The normalized state code or the original value if not found
 */
function normalizeState(state, countryCode) {
    if (!state || typeof state !== 'string') {
        return 'Unknown';
    }
    var normalized = state.trim().toUpperCase();
    if (!normalized) {
        return 'Unknown';
    }
    // Try US states first (most common)
    if (!countryCode || countryCode === 'US') {
        if (US_STATE_CODES[normalized]) {
            return US_STATE_CODES[normalized];
        }
    }
    // Try Canadian provinces
    if (!countryCode || countryCode === 'CA') {
        if (CA_PROVINCE_CODES[normalized]) {
            return CA_PROVINCE_CODES[normalized];
        }
    }
    // Try Australian states
    if (!countryCode || countryCode === 'AU') {
        if (AU_STATE_CODES[normalized]) {
            return AU_STATE_CODES[normalized];
        }
    }
    // Return the normalized (uppercase) state if no mapping found
    return normalized;
}
/**
 * Get the display name for a country code
 * @param countryCode - The ISO country code
 * @returns The display name or the code itself if not found
 */
function getCountryDisplayName(countryCode) {
    if (!countryCode)
        return 'Unknown';
    var code = countryCode.toUpperCase();
    return exports.COUNTRY_DISPLAY_NAMES[code] || code;
}
