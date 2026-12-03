/**
 * @file index.ts
 * @description Public API barrel for the Client Release Year feature module.
 */

export * from './types/year.types';
export * from './schemas/year.schema';
export * from './utils/yearHelpers';
export * from './services/yearClientService';
export * from './hooks/useClientYears';
export * from './hooks/useYearMovies';
export * from './components/YearBreadcrumb';
export * from './components/YearFilterBar';
export * from './components/YearMoviesView';
