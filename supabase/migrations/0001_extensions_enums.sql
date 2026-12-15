-- Phase 1: Extensions and enum types from docs/04_DATABASE_SCHEMA.md

create extension if not exists pg_trgm;
create extension if not exists unaccent;
create extension if not exists citext;

create type sex_t          as enum ('male', 'female', 'other');
create type goal_t         as enum ('lose', 'maintain', 'gain');
create type activity_t     as enum ('sedentary', 'light', 'moderate', 'active', 'very_active');
create type diet_t         as enum ('omnivore', 'vegetarian', 'eggetarian', 'vegan', 'pescatarian', 'keto', 'other');
create type meal_t         as enum ('breakfast', 'lunch', 'dinner', 'snack');
create type food_source_t  as enum ('seed', 'user', 'ai', 'off', 'usda');
create type item_source_t  as enum ('db', 'ai', 'manual');
create type group_role_t   as enum ('owner', 'admin', 'member');
create type habit_status_t as enum ('done', 'skipped_protected', 'missed');
create type app_role_t     as enum ('user', 'admin');
