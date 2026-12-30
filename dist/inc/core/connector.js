"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const connector_node_types_1 = require("@sentrodb/connector-node-types");
const hook_engine_1 = require("../services/hook-engine");
const integration_registry_1 = require("../services/integration-registry");
const webhook_store_1 = require("../services/webhook-store");
const approval_store_1 = require("../services/approval-store");
const serverMounter_1 = __importDefault(require("./serverMounter"));
const customizationStore_1 = require("./customizationStore");
class Connector {
    constructor(config) {
        this.serverMounter = serverMounter_1.default.instance;
        this.hooks = hook_engine_1.HookEngine.instance;
        this.integrations = integration_registry_1.IntegrationRegistry.instance;
        this.customize = (customizer) => {
            this.hooks.register(() => customizer());
            return this;
        };
        this.serverMounter.config = config;
        this.serverMounter.connector = this;
    }
    /**
     * Register an integration with a unique ID
     * @param id - Unique identifier for the integration
     * @param integration - The integration instance to register
     * @returns this for method chaining
     */
    use(id, integration) {
        this.integrations.register(id, integration);
        return this;
    }
    async start() {
        if (!this.serverMounter.config) {
            throw new Error("Config is not set");
        }
        // Load first: init() writes the types file from the loaded customizations
        customizationStore_1.CustomizationStore.instance.load();
        this.serverMounter.init();
        webhook_store_1.WebhookStore.instance.load();
        approval_store_1.ApprovalStore.instance.load();
        // const response = await generateJson(this.serverMounter.config);
        // this.serverMounter.schemaDetails = response;
    }
    async setDatabaseHandler(databaseHandler) {
        if (!this.serverMounter.config) {
            throw new Error("Config is not set");
        }
        this.serverMounter.databaseHandler = databaseHandler;
        await this.serverMounter.databaseHandler.connect({
            config: this.serverMounter.config.db,
        });
        this.serverMounter.schemaDetails =
            await this.serverMounter.databaseHandler.getSchemaDetails();
        (0, connector_node_types_1.installSchemaNamespace)(this.serverMounter.schemaDetails);
    }
    mountOnNestJs(app) {
        this.serverMounter.mountOnNestJs(app);
    }
    mountOnExpress(app) {
        this.serverMounter.mountOnExpress(app);
    }
    mountOnFastify(fastify) {
        this.serverMounter.mountOnFastify(fastify);
    }
    startStandaloneServer({ port }) {
        this.serverMounter.startStandaloneServer({ port });
    }
}
exports.default = Connector;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiY29ubmVjdG9yLmpzIiwic291cmNlUm9vdCI6IiIsInNvdXJjZXMiOlsiLi4vLi4vLi4vc3JjL2luYy9jb3JlL2Nvbm5lY3Rvci50cyJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiOzs7OztBQUFBLHlFQUF3RTtBQUV4RSx5REFBcUQ7QUFDckQsMkVBQXVFO0FBQ3ZFLDZEQUF5RDtBQUN6RCwrREFBMkQ7QUFHM0Qsb0VBQTRDO0FBQzVDLDZEQUEwRDtBQUUxRCxNQUFxQixTQUFTO0lBSzVCLFlBQVksTUFBdUI7UUFKNUIsa0JBQWEsR0FBa0IsdUJBQWEsQ0FBQyxRQUFRLENBQUM7UUFDckQsVUFBSyxHQUFHLHdCQUFVLENBQUMsUUFBUSxDQUFDO1FBQzVCLGlCQUFZLEdBQUcsMENBQW1CLENBQUMsUUFBUSxDQUFDO1FBT3BELGNBQVMsR0FBRyxDQUNWLFVBQW9DLEVBQ3BDLEVBQUU7WUFDRixJQUFJLENBQUMsS0FBSyxDQUFDLFFBQVEsQ0FBSSxHQUFHLEVBQUUsQ0FBQyxVQUFVLEVBQUUsQ0FBQyxDQUFDO1lBQzNDLE9BQU8sSUFBSSxDQUFDO1FBQ2QsQ0FBQyxDQUFDO1FBVEEsSUFBSSxDQUFDLGFBQWEsQ0FBQyxNQUFNLEdBQUcsTUFBTSxDQUFDO1FBQ25DLElBQUksQ0FBQyxhQUFhLENBQUMsU0FBUyxHQUFHLElBQUksQ0FBQztJQUN0QyxDQUFDO0lBU0Q7Ozs7O09BS0c7SUFDSCxHQUFHLENBQUksRUFBVSxFQUFFLFdBQWM7UUFDL0IsSUFBSSxDQUFDLFlBQVksQ0FBQyxRQUFRLENBQUMsRUFBRSxFQUFFLFdBQVcsQ0FBQyxDQUFDO1FBQzVDLE9BQU8sSUFBSSxDQUFDO0lBQ2QsQ0FBQztJQUVELEtBQUssQ0FBQyxLQUFLO1FBQ1QsSUFBSSxDQUFDLElBQUksQ0FBQyxhQUFhLENBQUMsTUFBTSxFQUFFLENBQUM7WUFDL0IsTUFBTSxJQUFJLEtBQUssQ0FBQyxtQkFBbUIsQ0FBQyxDQUFDO1FBQ3ZDLENBQUM7UUFFRCwwRUFBMEU7UUFDMUUsdUNBQWtCLENBQUMsUUFBUSxDQUFDLElBQUksRUFBRSxDQUFDO1FBQ25DLElBQUksQ0FBQyxhQUFhLENBQUMsSUFBSSxFQUFFLENBQUM7UUFDMUIsNEJBQVksQ0FBQyxRQUFRLENBQUMsSUFBSSxFQUFFLENBQUM7UUFDN0IsOEJBQWEsQ0FBQyxRQUFRLENBQUMsSUFBSSxFQUFFLENBQUM7UUFFOUIsa0VBQWtFO1FBQ2xFLCtDQUErQztJQUNqRCxDQUFDO0lBRUQsS0FBSyxDQUFDLGtCQUFrQixDQUFDLGVBQWdDO1FBQ3ZELElBQUksQ0FBQyxJQUFJLENBQUMsYUFBYSxDQUFDLE1BQU0sRUFBRSxDQUFDO1lBQy9CLE1BQU0sSUFBSSxLQUFLLENBQUMsbUJBQW1CLENBQUMsQ0FBQztRQUN2QyxDQUFDO1FBRUQsSUFBSSxDQUFDLGFBQWEsQ0FBQyxlQUFlLEdBQUcsZUFBZSxDQUFDO1FBQ3JELE1BQU0sSUFBSSxDQUFDLGFBQWEsQ0FBQyxlQUFlLENBQUMsT0FBTyxDQUFDO1lBQy9DLE1BQU0sRUFBRSxJQUFJLENBQUMsYUFBYSxDQUFDLE1BQU0sQ0FBQyxFQUFFO1NBQ3JDLENBQUMsQ0FBQztRQUVILElBQUksQ0FBQyxhQUFhLENBQUMsYUFBYTtZQUM5QixNQUFNLElBQUksQ0FBQyxhQUFhLENBQUMsZUFBZSxDQUFDLGdCQUFnQixFQUFFLENBQUM7UUFDOUQsSUFBQSw2Q0FBc0IsRUFBQyxJQUFJLENBQUMsYUFBYSxDQUFDLGFBQWEsQ0FBQyxDQUFDO0lBQzNELENBQUM7SUFFRCxhQUFhLENBQUMsR0FBUTtRQUNwQixJQUFJLENBQUMsYUFBYSxDQUFDLGFBQWEsQ0FBQyxHQUFHLENBQUMsQ0FBQztJQUN4QyxDQUFDO0lBRUQsY0FBYyxDQUFDLEdBQVE7UUFDckIsSUFBSSxDQUFDLGFBQWEsQ0FBQyxjQUFjLENBQUMsR0FBRyxDQUFDLENBQUM7SUFDekMsQ0FBQztJQUVELGNBQWMsQ0FBQyxPQUFZO1FBQ3pCLElBQUksQ0FBQyxhQUFhLENBQUMsY0FBYyxDQUFDLE9BQU8sQ0FBQyxDQUFDO0lBQzdDLENBQUM7SUFFRCxxQkFBcUIsQ0FBQyxFQUFFLElBQUksRUFBb0I7UUFDOUMsSUFBSSxDQUFDLGFBQWEsQ0FBQyxxQkFBcUIsQ0FBQyxFQUFFLElBQUksRUFBRSxDQUFDLENBQUM7SUFDckQsQ0FBQztDQUNGO0FBekVELDRCQXlFQyJ9