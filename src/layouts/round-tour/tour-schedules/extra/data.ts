import { ImageSourcePropType } from "react-native";



export class TourSchedule {
	constructor(
		readonly startDate: string,
		readonly startTime: string,
		readonly vehicleSeatLayoutId: string,
		readonly tags?: string[]
	) {}
}




