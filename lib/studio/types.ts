export type Channel = {
  id: string;
  name: string;
  kind: "standard" | "private" | "all_call";
  sort_order: number;
};

export type Crew = {
  user_id: string;
  name: string;
  role: string;
  avatar_url: string | null;
  muted: boolean;
};

export type StudioProduction = {
  id: string;
  name: string;
  status: string;
  all_call_active: boolean;
  director_id: string | null;
  org_name: string;
};

export type StudioMe = {
  id: string;
  name: string;
  canManage: boolean;
  isDirector: boolean;
  forcedMute: boolean;
};
