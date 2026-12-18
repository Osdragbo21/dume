export const MEDIA_SUMMARY_FRAGMENT = /* GraphQL */ `
  fragment MediaSummaryFragment on Media {
    id
    idMal
    type
    countryOfOrigin
    format
    status
    title {
      romaji
      english
      native
    }
    coverImage {
      large
      extraLarge
      color
    }
    genres
    isAdult
    averageScore
    episodes
    chapters
    duration
    nextAiringEpisode {
      episode
      airingAt
    }
  }
`;

export const MEDIA_DETAIL_FRAGMENT = /* GraphQL */ `
  fragment MediaDetailFragment on Media {
    ...MediaSummaryFragment
    description(asHtml: false)
    bannerImage
    season
    seasonYear
    volumes
    startDate {
      year
      month
      day
    }
    externalLinks {
      site
      url
      icon
      color
      type
    }
    streamingEpisodes {
      title
      thumbnail
      url
      site
    }
    relations {
      edges {
        relationType
        node {
          ...MediaSummaryFragment
        }
      }
    }
    recommendations(sort: RATING_DESC, perPage: 12) {
      nodes {
        mediaRecommendation {
          ...MediaSummaryFragment
        }
      }
    }
    trailer {
      id
      site
      thumbnail
    }
    studios {
      edges {
        isMain
        node {
          id
          name
          isAnimationStudio
        }
      }
    }
    characters(sort: [ROLE, FAVOURITES_DESC], perPage: 10) {
      edges {
        role
        node {
          id
          name {
            full
          }
          image {
            medium
          }
        }
        voiceActors(sort: [RELEVANCE, ID]) {
          id
          name {
            full
          }
          image {
            medium
          }
          languageV2
        }
      }
    }
  }
`;

const PAGE_INFO_FIELDS = /* GraphQL */ `
  pageInfo {
    total
    currentPage
    lastPage
    hasNextPage
    perPage
  }
`;

export const SEARCH_MEDIA_QUERY = /* GraphQL */ `
  ${MEDIA_SUMMARY_FRAGMENT}
  query SearchMedia(
    $page: Int
    $perPage: Int
    $search: String
    $type: MediaType
    $countryOfOrigin: CountryCode
    $genre: String
    $genreNotIn: [String]
    $status: MediaStatus
    $season: MediaSeason
    $seasonYear: Int
    $format: MediaFormat
    $sort: [MediaSort]
  ) {
    Page(page: $page, perPage: $perPage) {
      ${PAGE_INFO_FIELDS}
      media(
        search: $search
        type: $type
        countryOfOrigin: $countryOfOrigin
        genre: $genre
        genre_not_in: $genreNotIn
        status: $status
        season: $season
        seasonYear: $seasonYear
        format: $format
        sort: $sort
        isAdult: false
      ) {
        ...MediaSummaryFragment
      }
    }
  }
`;

export const TRENDING_MEDIA_QUERY = /* GraphQL */ `
  ${MEDIA_SUMMARY_FRAGMENT}
  query TrendingMedia(
    $page: Int
    $perPage: Int
    $type: MediaType
    $countryOfOrigin: CountryCode
    $genreNotIn: [String]
    $sort: [MediaSort]
  ) {
    Page(page: $page, perPage: $perPage) {
      ${PAGE_INFO_FIELDS}
      media(
        type: $type
        countryOfOrigin: $countryOfOrigin
        genre_not_in: $genreNotIn
        sort: $sort
        isAdult: false
      ) {
        ...MediaSummaryFragment
      }
    }
  }
`;

export const STUDIO_MEDIA_QUERY = /* GraphQL */ `
  ${MEDIA_SUMMARY_FRAGMENT}
  query StudioMedia($studioId: Int!, $page: Int, $perPage: Int) {
    Studio(id: $studioId) {
      id
      name
      media(page: $page, perPage: $perPage, sort: POPULARITY_DESC) {
        ${PAGE_INFO_FIELDS}
        nodes {
          ...MediaSummaryFragment
        }
      }
    }
  }
`;

export const MEDIA_DETAIL_QUERY = /* GraphQL */ `
  ${MEDIA_SUMMARY_FRAGMENT}
  ${MEDIA_DETAIL_FRAGMENT}
  query MediaDetail($id: Int!) {
    Media(id: $id, isAdult: false) {
      ...MediaDetailFragment
    }
  }
`;

export const WEEKLY_SCHEDULE_QUERY = /* GraphQL */ `
  ${MEDIA_SUMMARY_FRAGMENT}
  query WeeklySchedule(
    $page: Int
    $perPage: Int
    $startTimestamp: Int!
    $endTimestamp: Int!
    $mediaIds: [Int]
  ) {
    Page(page: $page, perPage: $perPage) {
      ${PAGE_INFO_FIELDS}
      airingSchedules(
        airingAt_greater: $startTimestamp
        airingAt_lesser: $endTimestamp
        sort: TIME
        mediaId_in: $mediaIds
      ) {
        id
        episode
        airingAt
        media {
          ...MediaSummaryFragment
          externalLinks {
            site
            url
            icon
            color
            type
          }
        }
      }
    }
  }
`;

export const BATCH_MEDIA_BY_IDS_QUERY = /* GraphQL */ `
  ${MEDIA_SUMMARY_FRAGMENT}
  query BatchMediaByIds($page: Int, $perPage: Int, $ids: [Int]) {
    Page(page: $page, perPage: $perPage) {
      ${PAGE_INFO_FIELDS}
      media(id_in: $ids, isAdult: false) {
        ...MediaSummaryFragment
      }
    }
  }
`;

export const AIRING_STATUS_BATCH_QUERY = /* GraphQL */ `
  query AiringStatusBatch($ids: [Int], $perPage: Int) {
    Page(page: 1, perPage: $perPage) {
      media(id_in: $ids, isAdult: false) {
        id
        status
        episodes
        nextAiringEpisode {
          episode
          airingAt
        }
      }
    }
  }
`;
