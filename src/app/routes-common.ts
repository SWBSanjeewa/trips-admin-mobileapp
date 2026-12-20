

export const routeTypes = [
		{name: "staff-service", themeColor: "#483248"},
		{name: "school-service", themeColor: "#8B8000"},
		{name: "route", themeColor: "#00008B"},
		{name: "tour", themeColor: "#2a8b00ff"},
		{name: "other", themeColor: "#A9A9A9"}
	]

export const routeBusTypes = [
		{name: "Super Luxury", themeColor: "#483248", ac: true, details: "Kinglong/ Yutong Coach"},
		{name: "Luxury", themeColor: "#00008B", ac: true, details: "Toyota Coaster/ Mitsubishi Rosa Bus"},
		{name: "Normal", themeColor: "#A9A9A9", ac: false, details: "Leyland/ Tata Bus"}
]


export const serviceTypes = [
		{name: "Super Luxury", themeColor: "#483248", ac: true, details: "Kinglong/ Yutong Coach"},
		{name: "Luxury", themeColor: "#00008B", ac: true, details: "Toyota Coaster/ Mitsubishi Rosa Bus"},
		{name: "Normal", themeColor: "#A9A9A9", ac: false, details: "Leyland/ Tata Bus"}
]

export const transportAuthorityTypes = [
		{name: "NTC", themeColor: "#483248", details: "National Transport Commission"},
		{name: "WP-RPTA", themeColor: "#23a038", ac: false, details: "Western Province Road Passenger Transport Authority"},
		{name: "CP-TSA", themeColor: "#00008B", details: "Central Province Transport Service Authority"},
		{name: "SP-RPTA", themeColor: "#A9A9A9", ac: false, details: "Southern Province Road Passenger Transport Authority"}
]

export const tourTags = [
			{key: "AC", value: "AC", themeColor: "#483248"},
			{key: "VIP", value: "VIP", themeColor: "#00008B"},
			{key: "Foreigners Only", value: "Foreigners Only", themeColor: "#483248"},
			{key: "Russians Only", value: "Russians Only", themeColor: "#00008B"},
			{key: "Guide", value: "Guide", themeColor: "#A9A9A9"}]

export const getTagColor = (tagKey) => {
	const tag = tourTags.find(p => p.key === tagKey);
	//console.log("tagKey"+tagKey+" "+tag?.themeColor);
	return tag?.themeColor;
}


export const getTransportAuthorityTypesIndexNumber1 = (transportAuthorityType): number => {
	
	//var index = 0;
	transportAuthorityTypes.map(function(element, index){
		console.log(index+"="+element?.name);
		if(element?.name == transportAuthorityType){
			console.log(index);
			return index;
		}
	});
	return 0;
};

export const getTransportAuthorityTypesIndexNumber = (transportAuthorityType): number => {
	var myindex = 0;
	transportAuthorityTypes.map(function(element, index){
		if(element.name == transportAuthorityType){
			myindex=index;
		}
	});
	return myindex;
};

export const getOperatorTypesIndexNumber = (operatorType): number => {
	var myindex = 0;
	operatorTypes.map(function(element, index){
		if(element.name == operatorType){
			myindex=index;
		}
	});
	return myindex;
};


export const getServiceTypesIndexNumber = (serviceType): number => {
	var myindex = 0;
	serviceTypes.map(function(element, index){
		if(element.name == serviceType){
			myindex=index;
		}
	});
	return myindex;
};

export const operatorTypes = [
		{name: "Private", themeColor: "#00008B"},
		{name: "SLTB", themeColor: "#483248"},
		{name: "Combined", themeColor: "#A9A9A9"}
]

export const busThemePhoto = [
		{operator: "Combined", typeOfService: "Super Luxury", url: "combined_super_luxury.png"},
		{operator: "Combined", typeOfService: "Normal", url: "combined_normal.png"},
		{operator: "Private", typeOfService: "Super Luxury", url: "private_super_luxury.png"},
		{operator: "Private", typeOfService: "Luxury", url: "private_luxury.png"},
		{operator: "Private", typeOfService: "Normal", url: "private_normal.png"},
		{operator: "SLTB", typeOfService: "Super Luxury", url: "sltb_super_luxury.png"},
		{operator: "SLTB", typeOfService: "Normal", url: "sltb_normal.png"},
]

const options = ['Option 1', 'Option 2', 'Option 3'];
export const routeBusTimetableTypes = [
		"Everyday",
		"Weekdays",
		"Weekends",
		"Selected Days",
		"Selected Dates"
]

export const noOfDays = Array.from({ length: 5 }, (_, i) => ({
	key: (i).toString(),
	value: `${i} Days`
}));

export const noOfHours = Array.from({ length: 24 }, (_, i) => ({
	key: (i).toString(),
	value: `${i} Hours`
}));

export const noOfMinutes = Array.from({ length: 60 }, (_, i) => ({
	key: (i + 1).toString(),
	value: `${i + 1} Mins`
}));

export const noOfFoldableSeats = Array.from({ length: 10 }, (_, i) => ({
	key: (i).toString(),
	value: `${i + 1} Mins`
}));



// "staff-service" -> "Staff Service"
export const routeTypeLabel = (type?: string): string =>
	(type || "").split("-").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

export const getRouteColor = (routeType) => {
	const rType = routeTypes.find(p => p.name === routeType);
	//console.log("routeType"+routeType+" "+rType?.themeColor);
	return rType?.themeColor;
}

export const vehcileTypes = [
	{name: "Van", details: "Passenger van: Toyota KDH, Nissan Caravan (up to 15 seats)", themeColor: "#9F1239"},
	{name: "Bus", details: "Passenger bus: Toyota Coaster, Mitsubishi Rosa, King Long", themeColor: "#0F766E"},
	{name: "Lorry", details: "Light/medium goods: Isuzu Elf, Mitsubishi Canter, Tata", themeColor: "#075985"},
	{name: "Truck", details: "Heavy goods: multi-axle, prime mover, container", themeColor: "#1F2937"}
]


// MaterialIcons name for a vehicle type.
export const vehicleTypeIcon = (vehicleType?: string) =>
	vehicleType === "Van" ? "airport-shuttle"
	: vehicleType === "Lorry" || vehicleType === "Truck" ? "local-shipping"
	: "directions-bus";

export const getVehicleColor = (vehicleType) => {
	const vType = vehcileTypes.find(p => p.name === vehicleType);
	return vType.themeColor;
}

export const getTourTypeColor = (tourType) => {
	const tType = tourTypes.find(p => p.name === tourType);
	return tType.themeColor;
}

export const getRouteBusThemePhotoUrl = (operator,typeOfService) => {
	console.log("### operator:"+operator+" typeOfService:"+typeOfService);
	const vType = busThemePhoto.find(p => p.operator === operator && p.typeOfService === typeOfService);
	console.log("## vType ##"+vType?.url);
	return vType?.url;
}

// For example: BASE_URL + /route_buses/combined_super_luxury.png

export const getSelectedDaysFromNumbers = (selectedDays) => {
	return selectedDays.replace("1", "SUN").replace("2", "MON").replace("3", "TUE").replace("4", "THU").replace("5", "FRI").replace("6", "SAT").replace("7", "SUN"); 
}

