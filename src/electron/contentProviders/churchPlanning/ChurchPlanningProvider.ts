import type express from "express"
import type { ChurchPlanningLive } from "../../../types/ChurchPlanning"
import { ContentProvider } from "../base/ContentProvider"
import { CHURCH_PLANNING_CLIENT_ID, CHURCH_PLANNING_PORT, CHURCH_PLANNING_URL, disconnect, getAccess, type ChurchPlanningAuthData, type ChurchPlanningScopes } from "./connect"
import { getSongs, getUpcomingServices, liveReporter, loadServices, searchSongs } from "./request"

/**
 * NT Show: songs and services from Church Planning (churchplanning.app). Not to be confused with Planning Center.
 *
 * This is the ONLY class that should import from connect.ts and request.ts.
 */
export class ChurchPlanningProvider extends ContentProvider<ChurchPlanningScopes, ChurchPlanningAuthData> {
    constructor() {
        super({
            providerId: "churchplanning",
            displayName: "Church Planning",
            port: CHURCH_PLANNING_PORT,
            clientId: CHURCH_PLANNING_CLIENT_ID,
            clientSecret: "", // public client: PKCE only
            apiUrl: `${CHURCH_PLANNING_URL}/api/v1`,
            scopes: ["read"] as const
        })
    }

    isConnected(): boolean {
        return this.access !== null
    }

    async connect(): Promise<ChurchPlanningAuthData | null> {
        this.access = await getAccess(true)
        return this.access
    }

    disconnect(): void {
        disconnect()
        this.access = null
    }

    async apiRequest(): Promise<any> {
        // Not used - request.ts owns the API calls
        return null
    }

    /** The person pressed "Connect" or "Update now" */
    async loadServices(): Promise<void> {
        return loadServices(true)
    }

    async startupLoad(): Promise<void> {
        return loadServices(false)
    }

    searchSongs = searchSongs
    getUpcomingServices = getUpcomingServices
    getSongs = getSongs
    setLive = (live: ChurchPlanningLive | null) => liveReporter.set(live)

    protected handleAuthCallback(_req: express.Request, _res: express.Response): void {
        // Not used - connect.ts handles authentication
    }

    protected async refreshToken(): Promise<ChurchPlanningAuthData | null> {
        return getAccess(false, true)
    }

    protected async authenticate(): Promise<ChurchPlanningAuthData | null> {
        return getAccess(true)
    }
}
