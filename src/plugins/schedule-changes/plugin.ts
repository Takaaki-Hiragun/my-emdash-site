import { definePlugin } from "emdash";
import { scheduleChangeTitle } from "../../utils/schedule-changes";

export function createPlugin() {
	return definePlugin({
		id: "clinic-schedule-titles",
		version: "0.1.0",
		capabilities: ["content:write", "schema:read"],
		hooks: {
			"content:beforeSave": async ({ collection, content, id }, ctx) => {
				if (collection !== "schedule_changes") return;
				const schema = await ctx.schema?.getCollection(collection);
				if (schema?.titleField !== "title") return;
				const prior = id && ctx.content ? await ctx.content.get(collection, id) : null;
				const title = scheduleChangeTitle({ ...prior?.data, ...content });
				if (title) return { ...content, title };
			},
		},
	});
}
