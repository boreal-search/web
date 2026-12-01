// Hand-written Database type for the control-plane schema in supabase/migrations.
// Regenerate with `supabase gen types typescript --linked > src/lib/supabase/types.ts`
// once the project is linked; keep the shape in sync with the migrations.

export type OrgRole = 'admin' | 'member';
export type SearchStatus =
	'ok' | 'forbidden' | 'timeout' | 'unreachable' | 'unavailable' | 'engine_error';
/** `add_org_member` result: the email had an account (member row) or not (pending invite). */
export type AddMemberResult = 'added' | 'invited';
export type AccessRequestStatus = 'open' | 'done';
export type TrailRelation = 'owner' | 'shared' | 'member';
/** A thumbs up or down on a search or a whole trail (search_ratings). */
export type Rating = 'good' | 'bad';
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
	public: {
		Tables: {
			profiles: {
				Row: {
					id: string;
					email: string;
					display_name: string | null;
					theme: 'system' | 'light' | 'dark';
					created_at: string;
				};
				Insert: {
					id: string;
					email: string;
					display_name?: string | null;
					theme?: 'system' | 'light' | 'dark';
					created_at?: string;
				};
				Update: {
					email?: string;
					display_name?: string | null;
					theme?: 'system' | 'light' | 'dark';
				};
				Relationships: [];
			};
			orgs: {
				Row: {
					id: string;
					slug: string;
					name: string;
					/** Keep queries, summaries and results in search_events for Boreal's quality review
					 * (default on; org admins switch it with `set_org_log_queries`). */
					log_queries: boolean;
					/** Off: no trails are stored for this org (separate from log_queries). */
					conversation_history: boolean;
					default_role: OrgRole;
					created_at: string;
				};
				Insert: {
					id?: string;
					slug: string;
					name: string;
					log_queries?: boolean;
					conversation_history?: boolean;
					default_role?: OrgRole;
					created_at?: string;
				};
				Update: {
					slug?: string;
					name?: string;
					log_queries?: boolean;
					conversation_history?: boolean;
					default_role?: OrgRole;
				};
				Relationships: [];
			};
			org_members: {
				Row: { org_id: string; user_id: string; role: OrgRole; created_at: string };
				Insert: { org_id: string; user_id: string; role?: OrgRole; created_at?: string };
				Update: { role?: OrgRole };
				Relationships: [
					{
						foreignKeyName: 'org_members_org_id_fkey';
						columns: ['org_id'];
						isOneToOne: false;
						referencedRelation: 'orgs';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'org_members_user_id_fkey';
						columns: ['user_id'];
						isOneToOne: false;
						referencedRelation: 'profiles';
						referencedColumns: ['id'];
					}
				];
			};
			org_data_sources: {
				Row: { org_id: string; data_source_id: string; created_at: string };
				Insert: { org_id: string; data_source_id: string; created_at?: string };
				Update: Record<string, never>;
				Relationships: [
					{
						foreignKeyName: 'org_data_sources_org_id_fkey';
						columns: ['org_id'];
						isOneToOne: false;
						referencedRelation: 'orgs';
						referencedColumns: ['id'];
					}
				];
			};
			public_data_sources: {
				Row: { data_source_id: string; created_at: string };
				Insert: { data_source_id: string; created_at?: string };
				Update: Record<string, never>;
				Relationships: [];
			};
			platform_admins: {
				Row: { user_id: string; created_at: string };
				Insert: { user_id: string; created_at?: string };
				Update: Record<string, never>;
				Relationships: [];
			};
			org_invites: {
				Row: {
					org_id: string;
					email: string;
					role: OrgRole;
					invited_by: string | null;
					created_at: string;
				};
				Insert: {
					org_id: string;
					email: string;
					role?: OrgRole;
					invited_by?: string | null;
					created_at?: string;
				};
				Update: { role?: OrgRole };
				Relationships: [
					{
						foreignKeyName: 'org_invites_org_id_fkey';
						columns: ['org_id'];
						isOneToOne: false;
						referencedRelation: 'orgs';
						referencedColumns: ['id'];
					}
				];
			};
			org_domains: {
				Row: { org_id: string; domain: string; created_at: string };
				Insert: { org_id: string; domain: string; created_at?: string };
				Update: Record<string, never>;
				Relationships: [
					{
						foreignKeyName: 'org_domains_org_id_fkey';
						columns: ['org_id'];
						isOneToOne: false;
						referencedRelation: 'orgs';
						referencedColumns: ['id'];
					}
				];
			};
			access_requests: {
				Row: {
					id: string;
					user_id: string;
					/** Copied from the requester's profile at insert. */
					email: string;
					organization: string;
					role: string | null;
					use_case: string;
					status: AccessRequestStatus;
					created_at: string;
				};
				/** `user_id` defaults to the caller; `email` and `created_at` are set by a trigger. */
				Insert: {
					id?: string;
					user_id?: string;
					email?: string;
					organization: string;
					role?: string | null;
					use_case: string;
					status?: 'open';
					created_at?: string;
				};
				/** Platform admins only, and only `status`. */
				Update: { status?: AccessRequestStatus };
				Relationships: [
					{
						foreignKeyName: 'access_requests_user_id_fkey';
						columns: ['user_id'];
						isOneToOne: false;
						referencedRelation: 'profiles';
						referencedColumns: ['id'];
					}
				];
			};
			search_events: {
				Row: {
					id: string;
					/** null: a search in the Public context. */
					org_id: string | null;
					user_id: string | null;
					data_source_ids: string[];
					query: string | null;
					query_length: number;
					top_k: number;
					rerank: boolean;
					status: SearchStatus;
					result_count: number | null;
					top_score: number | null;
					retrieval_ms: number | null;
					reranked: boolean | null;
					error: string | null;
					/** The stored trail step this search became; null when not stored. */
					trail_id: string | null;
					step_n: number | null;
					/** null when orgs.log_queries is false (as `query`). */
					resolved_query: string | null;
					/** The summary (Answer), or null; null when orgs.log_queries is false. */
					answer: Json | null;
					/** SearchResult[] without signed URLs (older rows: StepResult[]); null when orgs.log_queries is false. */
					results: Json | null;
					total_ms: number | null;
					/** The engine's version label ("2.0"); null on failure or from an older engine. */
					engine_version: string | null;
					/** The engine's plan (multi-part questions); null without one or with log_queries off. */
					plan: Json | null;
					created_at: string;
				};
				Insert: {
					id?: string;
					org_id?: string | null;
					user_id?: string | null;
					data_source_ids: string[];
					query?: string | null;
					query_length: number;
					top_k: number;
					rerank: boolean;
					status: SearchStatus;
					result_count?: number | null;
					top_score?: number | null;
					retrieval_ms?: number | null;
					reranked?: boolean | null;
					error?: string | null;
					trail_id?: string | null;
					step_n?: number | null;
					resolved_query?: string | null;
					answer?: Json | null;
					results?: Json | null;
					total_ms?: number | null;
					engine_version?: string | null;
					plan?: Json | null;
					created_at?: string;
				};
				Update: Record<string, never>;
				Relationships: [];
			};
			/** Platform admins only. One per (target, admin): a search or a whole trail, never both. */
			search_ratings: {
				Row: {
					search_event_id: string | null;
					trail_id: string | null;
					user_id: string;
					rating: Rating;
					note: string | null;
					updated_at: string;
				};
				/** `user_id` defaults to the caller. */
				Insert: {
					search_event_id?: string | null;
					trail_id?: string | null;
					user_id?: string;
					rating: Rating;
					note?: string | null;
					updated_at?: string;
				};
				Update: { rating?: Rating; note?: string | null; updated_at?: string };
				Relationships: [
					{
						foreignKeyName: 'search_ratings_search_event_id_fkey';
						columns: ['search_event_id'];
						isOneToOne: false;
						referencedRelation: 'search_events';
						referencedColumns: ['id'];
					}
				];
			};
			trails: {
				Row: {
					id: string;
					/** null: the Public context. */
					org_id: string | null;
					user_id: string;
					title: string;
					created_at: string;
					updated_at: string;
				};
				/** `user_id` defaults to the caller. */
				Insert: {
					id?: string;
					org_id: string | null;
					user_id?: string;
					title: string;
				};
				Update: { title?: string };
				Relationships: [
					{
						foreignKeyName: 'trails_org_id_fkey';
						columns: ['org_id'];
						isOneToOne: false;
						referencedRelation: 'orgs';
						referencedColumns: ['id'];
					}
				];
			};
			trail_groups: {
				Row: {
					id: string;
					user_id: string;
					/** null: the Public context. */
					org_id: string | null;
					/** Stored trimmed and lowercase (unique per user and context). */
					name: string;
					position: number;
					collapsed: boolean;
					created_at: string;
				};
				/** `user_id` defaults to the caller; `position` is set last by a trigger. */
				Insert: { id?: string; org_id: string | null; name: string };
				/** Owner and context are fixed. */
				Update: { name?: string; position?: number; collapsed?: boolean };
				Relationships: [];
			};
			/** One per (user, trail): which of the user's groups the trail sits in. */
			trail_placements: {
				/** `position`: the order inside the group; set first on filing by a trigger. */
				Row: { user_id: string; trail_id: string; group_id: string; position: number };
				Insert: { user_id?: string; trail_id: string; group_id: string };
				Update: { group_id?: string };
				Relationships: [
					{
						foreignKeyName: 'trail_placements_trail_id_fkey';
						columns: ['trail_id'];
						isOneToOne: false;
						referencedRelation: 'trails';
						referencedColumns: ['id'];
					},
					{
						foreignKeyName: 'trail_placements_group_id_fkey';
						columns: ['group_id'];
						isOneToOne: false;
						referencedRelation: 'trail_groups';
						referencedColumns: ['id'];
					}
				];
			};
			trail_shares: {
				Row: { trail_id: string; user_id: string; created_at: string };
				Insert: { trail_id: string; user_id: string };
				Update: Record<string, never>;
				Relationships: [
					{
						foreignKeyName: 'trail_shares_trail_id_fkey';
						columns: ['trail_id'];
						isOneToOne: false;
						referencedRelation: 'trails';
						referencedColumns: ['id'];
					}
				];
			};
			trail_steps: {
				Row: {
					id: string;
					trail_id: string;
					n: number;
					query: string;
					resolved_query: string;
					rewrite: boolean;
					scope: Json;
					builds_on: number | null;
					results: Json;
					answer: Json | null;
					readout: Json;
					created_at: string;
				};
				/** `n` and `created_at` are set by a trigger (pass any `n`, e.g. 0). */
				Insert: {
					id?: string;
					trail_id: string;
					n: number;
					query: string;
					resolved_query: string;
					rewrite?: boolean;
					scope: Json;
					builds_on?: number | null;
					results: Json;
					answer?: Json | null;
					readout: Json;
				};
				/** Completing a step: the summary once, and the final readout. */
				Update: { answer?: Json | null; readout?: Json };
				Relationships: [
					{
						foreignKeyName: 'trail_steps_trail_id_fkey';
						columns: ['trail_id'];
						isOneToOne: false;
						referencedRelation: 'trails';
						referencedColumns: ['id'];
					}
				];
			};
		};
		Views: {
			/**
			 * /admin/searches: a search with the latest rating of it and of its trail; or, for a
			 * rated trail none of whose searches is linked, the trail rating alone (`conversation`:
			 * id = trail_id, created_at = rated at, no search fields; user_id null when the trail
			 * isn't the reader's).
			 */
			search_review: {
				Row: {
					kind: 'search' | 'conversation';
					id: string;
					created_at: string;
					org_id: string | null;
					org_name: string | null;
					user_id: string | null;
					user_email: string | null;
					query: string | null;
					query_length: number;
					resolved_query: string | null;
					data_source_ids: string[];
					/** null for a conversation row. */
					status: SearchStatus | null;
					error: string | null;
					result_count: number | null;
					retrieval_ms: number | null;
					total_ms: number | null;
					trail_id: string | null;
					step_n: number | null;
					answer: Json | null;
					results: Json | null;
					/** The latest rating of this search (platform admins rate). */
					rating: Rating | null;
					note: string | null;
					/** Who gave `rating` (on a conversation row: `trail_rating`). */
					rated_by: string | null;
					/** The latest rating of its whole trail. */
					trail_rating: Rating | null;
					trail_note: string | null;
					engine_version: string | null;
					plan: Json | null;
				};
				Relationships: [];
			};
			org_search_daily: {
				Row: {
					/** null: the Public context (visible to platform admins only). */
					org_id: string | null;
					day: string;
					searches: number;
					ok: number;
					engine_errors: number;
					zero_result: number;
					active_users: number;
					p50_retrieval_ms: number | null;
					p95_retrieval_ms: number | null;
				};
				Relationships: [];
			};
		};
		Functions: {
			is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
			is_org_member: { Args: { p_org_id: string }; Returns: boolean };
			is_org_admin: { Args: { p_org_id: string }; Returns: boolean };
			owns_trail: { Args: { p_trail_id: string }; Returns: boolean };
			can_read_trail: { Args: { p_trail_id: string }; Returns: boolean };
			can_write_trail: { Args: { p_trail_id: string }; Returns: boolean };
			/** Not someone else's trail (a missing one is fine). */
			may_name_trail: { Args: { p_trail_id: string }; Returns: boolean };
			/** Platform admins and the org's admins. */
			set_org_log_queries: { Args: { p_org_id: string; p_on: boolean }; Returns: undefined };
			keeps_trails: { Args: { p_org_id: string | null }; Returns: boolean };
			can_place_trail: { Args: { p_trail_id: string; p_group_id: string }; Returns: boolean };
			/** Positions from array order, for the caller's groups in one context. Idempotent. */
			reorder_trail_groups: { Args: { org: string | null; ids: string[] }; Returns: undefined };
			/** Positions from array order, for the caller's trails in one of their groups. Idempotent. */
			reorder_group_trails: { Args: { grp: string; ids: string[] }; Returns: undefined };
			/** Owner, shares, and (to the owner only) org members it could be shared with. */
			trail_people: {
				Args: { p_trail_id: string };
				Returns: {
					user_id: string;
					email: string;
					display_name: string | null;
					relation: TrailRelation;
				}[];
			};
			add_org_member: {
				Args: { p_org_id: string; p_email: string; p_role: OrgRole };
				Returns: AddMemberResult;
			};
			admin_last_sign_ins: {
				Args: { p_user_ids: string[] };
				Returns: { user_id: string; last_sign_in_at: string | null }[];
			};
		};
		Enums: { org_role: OrgRole; search_status: SearchStatus; search_rating: Rating };
		CompositeTypes: Record<string, never>;
	};
}
