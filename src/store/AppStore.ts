import { fullNumber } from "../services/phone-number";
import { remove, toJS } from "mobx";
import { types } from "mobx-state-tree";
import { cast } from "mobx-state-tree"
import NewRouteVirtualBusStore, {Timetable,Schedule} from "./RouteBusStore";

import TourSchedule from "./TourSchedule";


import TourStore from "./TourStore";
import StoppingStore from "./Stopping";
import VehcleSeatLayout from "./VehcleSeatLayout";
import vehicleSeatLayoutList from "../layouts/service-bus/vehicle-seat-layout-list";
import tourSchedule from "../layouts/round-tour/tour-schedule";
import { BASE_URL } from "../config";






const User = types.model({
  name: types.optional(types.string, ""),
  mobileNumber: types.optional(types.string, ""),
  accessToken: types.optional(types.string, ""),
  countryCode: types.optional(types.string, ""),
  role: types.optional(types.string, ""),
  defaultTransportServiceId: types.optional(types.string, ""),
  homeTown: types.maybeNull(types.frozen<{ place: string; latitude: number; longitude: number }>()),
})
.views((self) => ({
  get isAdmin(): boolean {
    return self.role === "admin";
  },
}))
.actions((self) => ({
  setMobileNumber(mobileNumber){
      self.mobileNumber=mobileNumber;
  },  
  setName(name){
    self.name=name;
  }, 
  setAccessToken(accessToken){
    self.accessToken=accessToken;
  }, 
  setRole(role){
    self.role=role;
  }, 
  setCountryCode(countryCode){
    self.countryCode=countryCode;
  }, 
  setDefaultTransportServiceId(defaultTransportServiceId){
    self.defaultTransportServiceId=defaultTransportServiceId;
  }, 
  setHomeTown(homeTown: { place: string; latitude: number; longitude: number } | null){
    self.homeTown = homeTown;
  },
  reset(){
    self.name="";
    self.mobileNumber="";
    self.role="";
    self.countryCode="";
    self.homeTown=null;
  }, 
}))

const Driver = types.model({
  name: types.optional(types.string, ""),
  mobileNumber: types.optional(types.string, ""),
})
.actions((self) => ({
  addDriver(name, mobileNumber){
      self.name=name;
      self.mobileNumber=mobileNumber;
  },
  setName(name){
    this.name= name;
  },
  setMobileNumber(mobileNumber){
    this.mobileNumber=mobileNumber;
  },
  reset(){
    self.name="";
    self.mobileNumber="";
  },
}))


const Owner = types.model({
  name: types.optional(types.string, ""),
  mobileNumber: types.optional(types.string, ""),
})
.actions((self) => ({
  addOwner(name, mobileNumber){
      self.name=name;
      self.mobileNumber=mobileNumber;
  },
  setName(name){
    this.name= name;
  },
  setMobileNumber(mobileNumber){
    this.mobileNumber=mobileNumber;
  },
  reset(){
    self.name="";
    self.mobileNumber="";
  },
}))


const RouteBus = types.model({
  id: types.optional(types.string, ""),
  title: types.optional(types.string, ""),
  routeNo: types.optional(types.string, ""),
  transportAuthority: types.optional(types.string, ""),
  typeOfService: types.optional(types.string, "")

})
.actions((self) => ({
  addRouteBus(id, title, routeNo, transportAuthority, typeOfService){
      self.id=id;
      self.title=title;
      self.routeNo=routeNo;
      self.transportAuthority=transportAuthority;
      self.typeOfService=typeOfService;  
  },
  setTitle(title){
    self.title= title;
  },
  setId(id){
    self.id= id;
  },
  setRouteNo(routeNo){
    self.routeNo=routeNo;
  },
  setTransportAuthority(transportAuthority) {
    self.transportAuthority = transportAuthority;
  },
  setTypeOfService(typeOfService){
    self.typeOfService=typeOfService;
  },
  reset(){
    self.id="";
    self.title="";
    self.routeNo="";
    self.transportAuthority="";
    self.typeOfService="";
  }
}))


// A place on the map where the service would rather work, such as a town.
const ServiceArea = types.model({
  id: types.optional(types.string, ""),
  place: types.optional(types.string, ""),
  latitude: types.optional(types.number, 0),
  longitude: types.optional(types.number, 0),
});

// The same place twice: the same name, or within about 100 m.
export const isSameArea = (a: { place: string; latitude: number; longitude: number }, place: string, latitude: number, longitude: number) =>
  a.place.trim().toLowerCase() === place.trim().toLowerCase()
  || (Math.abs(a.latitude - latitude) < 0.001 && Math.abs(a.longitude - longitude) < 0.001);

// Service areas as sent by the server, without broken entries.
const readServiceAreaList = (list: any) => (Array.isArray(list) ? list : [])
  .filter((a) => a && a.place && Number.isFinite(Number(a.latitude)) && Number.isFinite(Number(a.longitude)))
  .map((a) => ({ id: String(a.id || ""), place: String(a.place), latitude: Number(a.latitude), longitude: Number(a.longitude) }));

const Vehicle = types.model({
  vehicleType: types.optional(types.string, "Van"),
  id: types.optional(types.string, ""),
  vehicleSeatLayoutId: types.optional(types.string, ""),
  title: types.optional(types.string, ""),
  regNumber: types.optional(types.string, ""),
  photos: types.array(types.string),
  serviceAreas: types.array(ServiceArea),   // where this vehicle would rather work
  parkingLocationId: types.optional(types.string, ""),   // one of the service's parking locations; "" = its default
  routeBus: types.optional(RouteBus,{}) 
})
.actions((self) => ({
  addVehicle(id, title, regNumber, vehicleType){
      self.id=id;
      self.title=title;
      self.regNumber=regNumber;
      self.vehicleType=vehicleType;
  },
  addRouteBus(id, title, routeNo, transportAuthority, typeOfService){
      self.routeBus.id=id;
      self.routeBus.title=title;
      self.routeBus.routeNo=routeNo;
      self.routeBus.transportAuthority=transportAuthority;
      self.routeBus.typeOfService=typeOfService;  
  },
  setTitle(title){
    self.title= title;
  },
  setId(id){
    self.id= id;
  },
  setVehicleSeatLayoutId(vehicleSeatLayoutId){
    self.vehicleSeatLayoutId= vehicleSeatLayoutId;
  },
  setRegNumber(regNumber){
    self.regNumber=regNumber;
  },
  setVehicleType(vehicleType) {
    self.vehicleType = vehicleType;
  },
  reset(){
    self.title="";
    self.regNumber="";
    self.photos= String[0];
  },
  addPhoto(photo){
      self.photos.push(photo);
  },
  setPhotos(photos){
      self.photos.replace(photos || []);
  },
  addPhotoAfterIndex(photo,index){
      console.log(photo);
       self.photos.splice(index+1, 0, photo);
  },
  getPhoto(index){
    return self.photos[index];
  },
  deletePhoto(index){
    self.photos.remove(self.photos[index]);
  },
}))

const Watcher = types.model({
  name: types.optional(types.string, ""),
  mobileNumber: types.optional(types.string, ""),
})
.actions((self) => ({
  addWatcher(name, mobileNumber){
      self.name=name;
      self.mobileNumber=mobileNumber;  
  },
  updateName(name){
    self.name=name;
  },
}))


const Passenger = types.model({
  name: types.optional(types.string, ""),
  mobileNumber: types.optional(types.string, ""),
  journeyStart: types.optional(types.string, ""),
  journeyStartLatitude: types.optional(types.number, 0.0),
  journeyStartLongitude: types.optional(types.number, 0.0),
  journeyEnd: types.optional(types.string, ""),
  journeyEndLatitude: types.optional(types.number, 0.0),
  journeyEndLongitude: types.optional(types.number, 0.0),
  returnJourneyStart: types.optional(types.string, ""),
  returnJourneyStartLatitude: types.optional(types.number, 0.0),
  returnJourneyStartLongitude: types.optional(types.number, 0.0),
  returnJourneyEnd: types.optional(types.string, ""),
  returnJourneyEndLatitude: types.optional(types.number, 0.0),
  returnJourneyEndLongitude: types.optional(types.number, 0.0),
  journeyWeekdays: types.optional(types.string, "2,3,4,5,6"),
  returnJourneyWeekdays: types.optional(types.string, "2,3,4,5,6"),
  watchers: types.array(Watcher),
  // PENDING, ACCEPTED, REJECTED or UNSUBSCRIBE; "" for passengers added before statuses existed.
  // Only shown here: the server sets it and ignores the one sent with the list.
  status: types.optional(types.string, "PENDING"),
})
.actions((self) => ({
  addPassenger(name, mobileNumber, journeyStart, journeyStartLatitude, journeyStartLongitude,journeyEnd,journeyEndLatitude, journeyEndLongitude,returnJourneyStart, returnJourneyStartLatitude, returnJourneyStartLongitude,returnJourneyEnd,returnJourneyEndLatitude, returnJourneyEndLongitude,journeyWeekdays,returnJourneyWeekdays, watchers, status = "PENDING"){
      self.name=name;
      self.mobileNumber=mobileNumber;

      self.journeyStart=journeyStart;
      self.journeyStartLatitude=journeyStartLatitude;
      self.journeyStartLongitude=journeyStartLongitude;

      self.journeyEnd=journeyEnd;
      self.journeyEndLatitude=journeyEndLatitude;
      self.journeyEndLongitude=journeyEndLongitude;

      self.returnJourneyStart=returnJourneyStart;
      self.returnJourneyStartLatitude=returnJourneyStartLatitude;
      self.returnJourneyStartLongitude=returnJourneyStartLongitude;

      self.returnJourneyEnd=returnJourneyEnd;
      self.returnJourneyEndLatitude=returnJourneyEndLatitude;
      self.returnJourneyEndLongitude=returnJourneyEndLongitude;


      self.journeyWeekdays=journeyWeekdays;
      self.returnJourneyWeekdays=returnJourneyWeekdays;

     // self.watchers = watchers;
      self.status = status; 
     
  },
  updateName(name){
    self.name=name;
  },
  addWatcher(name, mobileNumber){
    self.watchers.push({
      name,
      mobileNumber
    })
  },
  findWatcher(mobileNumber){
    const watcher = self.watchers.find(p => p.mobileNumber === mobileNumber);
    return watcher;
  },
  deleteWatcher(mobileNumber){
    const watcher = self.watchers.find(p => p.mobileNumber === mobileNumber);
    self.watchers.remove(watcher);
  },
  updateWatcher(name, mobileNumber){
    const watcher = self.watchers.find(p => p.mobileNumber === mobileNumber);
    watcher.mobileNumber=mobileNumber;
    watcher.name=name;
  },
  updateJourneyStart(journey, latitude, longitude){
    self.journeyStart=journey;
    self.journeyStartLatitude=latitude;
    self.journeyStartLongitude=longitude;
  },
  updateJourneyEnd(journey, latitude, longitude){
    self.journeyEnd=journey;
    self.journeyEndLatitude=latitude;
    self.journeyEndLongitude=longitude;
  },
  updateReturnJourneyStart(journey, latitude, longitude){
    self.returnJourneyStart=journey;
    self.returnJourneyStartLatitude=latitude;
    self.returnJourneyStartLongitude=longitude;
  },
  updateReturnJourneyEnd(journey, latitude, longitude){
    self.returnJourneyEnd=journey;
    self.returnJourneyEndLatitude=latitude;
    self.returnJourneyEndLongitude=longitude;
  },
  updateRegularInfo(name, mobileNumber,journeyWeekdays,returnJourneyWeekdays){
    self.name=name;
    self.mobileNumber=mobileNumber;
    self.journeyWeekdays=journeyWeekdays;
    self.returnJourneyWeekdays=returnJourneyWeekdays;
  },
  reset(){
    self.name="";
    self.mobileNumber="";

    self.journeyStart="";
    self.journeyStartLatitude=0.0;
    self.journeyStartLongitude=0.0;

    self.journeyEnd="";
    self.journeyEndLatitude=0.0;
    self.journeyEndLongitude=0.0;

    self.returnJourneyStart="";
    self.returnJourneyStartLatitude=0.0;
    self.returnJourneyStartLongitude=0.0;

    self.returnJourneyEnd="";
    self.returnJourneyEndLatitude=0.0;
    self.returnJourneyEndLongitude=0.0;

    self.watchers = Watcher[0];
    self.status = "PENDING";
  },
  
  
}))



const Stopping = types.model({
  place: types.optional(types.string, ""),
  latitude: types.optional(types.number, 0.0),
  longitude: types.optional(types.number, 0.0),
  time: types.string,
})
.actions((self) => ({
  setTime(time) {
    self.time = time;
  }
})
);


const StoppingPlace = types.model({
  place: types.optional(types.string, "")
})
.actions((self) => ({
  setPlace(place) {
    self.place = place;
  }
})
);


const Route = types.model({
  stoppings: types.array(Stopping),
  runningDays: types.string,
  live: types.optional(types.boolean, false)
})



const NewBusStore = types
  .model({
    objectId: types.optional(types.string, ""),
    transportServiceId: types.optional(types.string, ""),
    transportServiceName: types.optional(types.string, ""),
    drivers: types.array(Driver),
    routeType: types.optional(types.string, "staff-service"),
    registrationNumber: types.optional(types.string, ""),
    title: types.optional(types.string, ""),
    description: types.optional(types.string, ""),
    stoppings: types.array(StoppingPlace),
    vehicleId: types.optional(types.string, ""),
    countryCode: types.optional(types.string, ""),
    passengers: types.array(Passenger),
    journey: types.optional(Route, {
      stoppings: [],
      runningDays: "2,3,4,5,6",
      live: false
    }),
    returnJourney: types.optional(Route, {
      stoppings: [],
      runningDays: "2,3,4,5,6",
      live: false
    }),
    // Single dates ({ date: "2026-12-19", note }) for both journeys, ticked on the Schedule page with why;
    // a date is in one list at most. Runs on these besides the running days:
    extraDates: types.array(types.frozen<{ date: string; note?: string }>()),
    // Doesn't run on these, even on a running day:
    notRunningDates: types.array(types.frozen<{ date: string; note?: string }>()),
  })
  .actions((self) => ({
    reset() {
      console.log("self::"+self);
      self.objectId = "";
      self.routeType = "";
      self.registrationNumber = "";
      self.title = "";
      self.description = "";
      self.vehicleId = "";
      self.stoppings= String[0];
      self.drivers = Driver[0];
      self.passengers = Passenger[0];
      self.journey.stoppings = Stopping[0];
      self.returnJourney.stoppings = Stopping[0];
      self.extraDates = cast([]);
      self.notRunningDates = cast([]);
      self.journey.live=false;
      self.returnJourney.live=false;
      self.transportServiceId = "";
      self.transportServiceName = "";
      self.countryCode="";
      
    },
    populate(bus) {
      self.objectId = bus._id;
      self.registrationNumber = bus.registrationNumber;
      self.title = bus.title;
      self.description = bus.description;
      self.routeType = bus.routeType;
      self.drivers = bus.drivers;
      //self.owners = bus.owners;
      self.vehicleId = bus.vehicleId || "";
      self.countryCode = bus.countryCode;
      //self.passengers = bus.passengers;
      self.transportServiceId = bus.transportServiceId;
      self.transportServiceName = bus.transportServiceName;
      
      //self.journey.stoppings = bus.journey.stoppings;
      //self.returnJourney = bus.returnJourney;
    },
    setObjectId(objectId) {
      self.objectId = objectId;
    },
    // Both lists as the server has them.
    setBusDates(extraDates, notRunningDates) {
      self.extraDates = cast(Array.isArray(extraDates) ? extraDates : []);
      self.notRunningDates = cast(Array.isArray(notRunningDates) ? notRunningDates : []);
    },
    setCountryCode(countryCode) {
      self.countryCode = countryCode;
    },
    setTransportServiceId(transportServiceId) {
      self.transportServiceId = transportServiceId;
    },
    setTransportServiceName(transportServiceName) {
      self.transportServiceName = transportServiceName;
    },
    setRouteType(routeType) {
      self.routeType = routeType;
    },
    setTitle(title) {
      self.title = title;
    },
    setRegistrationNumber(registrationNumber) {
      self.registrationNumber = registrationNumber;
    },
    setDescription(description) {
      self.description = description;
    },
    // The transport service vehicle this bus runs as; "" when none is chosen.
    setVehicleId(vehicleId) {
      self.vehicleId = vehicleId || "";
    },

    /*
    addStopping(stopping){
      self.stoppings.push(stopping);
    },
    addStoppingAtIndex(stopping,index){
      self.stoppings.splice(index, 0, stopping);
    },
    getIndex(stopping){
      return self.stoppings.findIndex(q => q === stopping);
    },
    getStopping(index){
      return self.stoppings[index];
    },
    deleteStopping(stopping){
      const s = self.stoppings.find(s => s === stopping);
      self.stoppings.remove(s);
    },

    place: types.optional(types.string, ""),
  latitude: types.optional(types.number, 0.0),
  longitude: types.optional(types.number, 0.0),
  time: types.string,

    */
    addStopping(place){
      console.log("Adding place::#"+place);
      self.stoppings.push({
        place
      })
    },
    addStoppingAtIndex(place,index){
      console.log("Adding place::#"+place+" index:"+index);
      self.stoppings.splice(index, 0, {place});
    },
    

    getIndex(stopping){
      return self.stoppings.findIndex(q => q === stopping);
    },
    getStopping(index){
      return self.stoppings[index];
    },
    deleteStopping(index){
      //const s = self.stoppings.find(s => s === stopping);
      self.stoppings.remove(self.stoppings[index]);
    },
    addPassenger1(name, mobileNumber){
      self.passengers.push({
        name,
        mobileNumber,
        status: "PENDING"
      })
    },
    addPassenger(name, mobileNumber, journeyStart, journeyStartLatitude, journeyStartLongitude,journeyEnd,journeyEndLatitude, journeyEndLongitude,returnJourneyStart, returnJourneyStartLatitude, returnJourneyStartLongitude,returnJourneyEnd,returnJourneyEndLatitude, returnJourneyEndLongitude,journeyWeekdays,returnJourneyWeekdays, watchers, status?){
     
      self.passengers.push({
      name,
      mobileNumber,
      journeyStart,
      journeyStartLatitude,
      journeyStartLongitude,

      journeyEnd,
      journeyEndLatitude,
      journeyEndLongitude,

      returnJourneyStart,
      returnJourneyStartLatitude,
      returnJourneyStartLongitude,

      returnJourneyEnd,
      returnJourneyEndLatitude,
      returnJourneyEndLongitude,


      journeyWeekdays,
      returnJourneyWeekdays,

      watchers,
      status
     
    })
      
  },
    addPassengerMore(name, mobileNumber, journeyStart, journeyStartLatitude, journeyStartLongitude,journeyEnd,journeyEndLatitude, journeyEndLongitude,returnJourneyStart, returnJourneyStartLatitude, returnJourneyStartLongitude,returnJourneyEnd,returnJourneyEndLatitude, returnJourneyEndLongitude,journeyWeekdays,returnJourneyWeekdays){
      console.log("Saving passenger::::::"+journeyStartLatitude+","+journeyStartLongitude);
      self.passengers.push({
        name,
        mobileNumber,
        journeyStart,
        journeyStartLatitude,
        journeyStartLongitude,
        journeyEnd,
        journeyEndLatitude,
        journeyEndLongitude,
        returnJourneyStart,
        returnJourneyStartLatitude,
        returnJourneyStartLongitude,
        returnJourneyEnd,
        returnJourneyEndLatitude,
        returnJourneyEndLongitude,
        journeyWeekdays,
        returnJourneyWeekdays
      })
    },
    updatePassenger(name, mobileNumber, journeyStart, journeyStartLatitude, journeyStartLongitude,journeyEnd,journeyEndLatitude, journeyEndLongitude,returnJourneyStart, returnJourneyStartLatitude, returnJourneyStartLongitude,returnJourneyEnd,returnJourneyEndLatitude, returnJourneyEndLongitude,journeyWeekdays,returnJourneyWeekdays){
      const passenger = self.passengers.find(p => p.mobileNumber === mobileNumber);

      passenger.mobileNumber=mobileNumber;
      passenger.name=name;
      passenger.journeyStart=journeyStart;
      passenger.journeyStartLatitude=journeyStartLatitude;
      passenger.journeyStartLongitude=journeyStartLongitude;

      passenger.journeyEnd=journeyEnd;
      passenger.journeyEndLatitude=journeyEndLatitude;
      passenger.journeyEndLongitude=journeyEndLongitude;

      passenger.returnJourneyStart=returnJourneyStart;
      passenger.returnJourneyStartLatitude=returnJourneyStartLatitude;
      passenger.returnJourneyStartLongitude=returnJourneyStartLongitude;

      passenger.returnJourneyEnd=returnJourneyEnd;
      passenger.returnJourneyEndLatitude=returnJourneyEndLatitude;
      passenger.returnJourneyEndLongitude=returnJourneyEndLongitude;
      
      passenger.journeyWeekdays=journeyWeekdays;
      passenger.returnJourneyWeekdays=returnJourneyWeekdays;
    },
    addPassengerAtIndex(name, mobileNumber, journeyStart, journeyStartLatitude, journeyStartLongitude,journeyEnd,journeyEndLatitude, journeyEndLongitude,returnJourneyStart, returnJourneyStartLatitude, returnJourneyStartLongitude,returnJourneyEnd,returnJourneyEndLatitude, returnJourneyEndLongitude,journeyWeekdays,returnJourneyWeekdays,index){
      console.log("Saving:"+journeyWeekdays+","+journeyStartLongitude);
      self.passengers.splice(index, 0, {
        name,
        mobileNumber,
        journeyStart,
        journeyStartLatitude,
        journeyStartLongitude,
        journeyEnd,
        journeyEndLatitude,
        journeyEndLongitude,
        returnJourneyStart,
        returnJourneyStartLatitude,
        returnJourneyStartLongitude,
        returnJourneyEnd,
        returnJourneyEndLatitude,
        returnJourneyEndLongitude,
        journeyWeekdays,
        returnJourneyWeekdays
      })
    },
    // Takes over the statuses of the server's passenger list. It may hold "+94771234567" for a number typed as
    // "077 123 4567".
    updatePassengerStatuses(saved){
      const full = (number) => fullNumber(number, self.countryCode);
      self.passengers.forEach((passenger) => {
        const match = saved.find(p => full(p.mobileNumber) === full(passenger.mobileNumber));
        // One that isn't saved yet keeps its status.
        if(match) passenger.status = match.status || "";
      });
    },
    findPassenger(mobileNumber){
      const passenger = self.passengers.find(p => p.mobileNumber === mobileNumber);
      return passenger;
    },
    findJourneyPassengerForDay(dayOfTheWeek){
      
      const passengersLocal=[];
      self.passengers.map(function(passenger, index){
        if(passenger.journeyWeekdays.indexOf(dayOfTheWeek) > 0)
          passengersLocal.push(passenger);
      })
      console.log("### findJourneyPassengerForDay dayOfTheWeek"+dayOfTheWeek+" size:"+passengersLocal.length);
      return passengersLocal;
    },
    deletePassenger(mobileNumber){
      const passenger = self.passengers.find(p => p.mobileNumber === mobileNumber);
      self.passengers.remove(passenger);
    },
    addDriver(name, mobileNumber){
      console.log("addDriver:::"+name+","+mobileNumber);
      self.drivers.push({
        name,
        mobileNumber
      })
    },
    findDriver(mobileNumber){
      const driver = self.drivers.find(p => p.mobileNumber === mobileNumber);
      return driver;
    },
    deleteDriver(mobileNumber){
      const driver = self.drivers.find(p => p.mobileNumber === mobileNumber);
      self.drivers.remove(driver);
    },
    updateDriver(name, mobileNumber){
      console.log("updateDriver:::"+mobileNumber);
      const driver = self.drivers.find(p => p.mobileNumber === mobileNumber);
      driver.mobileNumber=mobileNumber;
      driver.name=name;
    },
    /*
    addOwner(name, mobileNumber){
      self.owners.push({
        name,
        mobileNumber
      })
    },
    findOwner(mobileNumber){
      const owner = self.owners.find(p => p.mobileNumber === mobileNumber);
      return owner;
    },
    deleteOwner(mobileNumber){
      const owner = self.owners.find(p => p.mobileNumber === mobileNumber);
      self.owners.remove(owner);
    },
    updateOwner(name, mobileNumber){
      const owner = self.owners.find(p => p.mobileNumber === mobileNumber);
      owner.mobileNumber=mobileNumber;
      owner.name=name;
    },
    */
    // Stops are edited by position in the list: copied ones have no coordinates to tell them apart.
    updateStoppingAt(isReturn, index, place, latitude, longitude, time){
      const stopping = (isReturn ? self.returnJourney : self.journey).stoppings[index];
      if(!stopping) return;
      stopping.place = place;
      stopping.latitude = latitude;
      stopping.longitude = longitude;
      stopping.time = time;
    },
    deleteStoppingAt(isReturn, index){
      (isReturn ? self.returnJourney : self.journey).stoppings.splice(index, 1);
    },
    setJourneyLive(live){
      self.journey.live = live;
    },
    setJourneyRunningDays(runningDays){
      self.journey.runningDays = runningDays;
    },
    addJourneyStopping(place,latitude, longitude,time){
      console.log("storing:"+place+","+latitude);
      self.journey.stoppings.push({
        place,
        latitude,
        longitude,
        time,
      })
    },
    updateJourneyStopping(oldLatitude, oldLongitude,place,latitude, longitude,time){
      const oldStopping = self.journey.stoppings.find(s => s.latitude === oldLatitude && s.longitude === oldLongitude);
      oldStopping.latitude = latitude;
      oldStopping.longitude = longitude;
      oldStopping.place = place;
      oldStopping.time = time;
    },
    deleteJourneyStopping(stopping){
      self.journey.stoppings.remove(stopping);
    },
    deleteJourneyStoppingById(latitude, longitude){
      const stopping = self.journey.stoppings.find(s => s.latitude === latitude && s.longitude === longitude);
      console.log("####"+stopping.latitude+","+stopping.longitude);
      self.journey.stoppings.remove(stopping);
    },
    addJourneyStoppingAtIndex(place,latitude, longitude,index,time){
      self.journey.stoppings.splice(index, 0, {
        place,
        latitude,
        longitude,
        time,
      });
    },
    setReturnJourneyLive(live){
      self.returnJourney.live = live;
    },
    setReturnJourneyRunningDays(runningDays){
      self.returnJourney.runningDays = runningDays;
    },
    addReturnJourneyStopping(place,latitude, longitude,time){
      console.log("storing:"+place+","+latitude);
      self.returnJourney.stoppings.push({
        place,
        latitude,
        longitude,
        time,
      })
    },
    updateReturnJourneyStopping(oldLatitude, oldLongitude,place,latitude, longitude,time){
      console.log("length::"+ self.returnJourney.stoppings.length);
      console.log("latitude::"+ latitude);
      console.log("oldLatitude::"+ oldLatitude);
      const oldStopping = self.returnJourney.stoppings.find(s => s.latitude === oldLatitude && s.longitude === oldLongitude);
      oldStopping.latitude = latitude;
      oldStopping.longitude = longitude;
      oldStopping.place = place;
      oldStopping.time = time;
    },
    deleteReturnStopping(stopping){
      self.returnJourney.stoppings.remove(stopping);
    },
    deleteReturnJourneyStoppingById(latitude, longitude){
      const stopping = self.returnJourney.stoppings.find(s => s.latitude === latitude && s.longitude === longitude);
      self.returnJourney.stoppings.remove(stopping);
    },
    addReturnJourneyStoppingAtIndex(place,latitude, longitude,index,time){
      self.returnJourney.stoppings.splice(index, 0, {
        place,
        latitude,
        longitude,
        time,
      });
    }
  }))
  .views((self) => ({
    getPassengers() {
      return self.passengers.length;
    }
  })
);

const BusStopping = types.model({
  place: types.optional(types.string, ""),
  latitude: types.optional(types.string, ""),
  longitude: types.optional(types.string, ""),
  // Buses created from Add Bus store stopping locations as { place } only, without a time.
  time: types.optional(types.string, ""),
})
.actions((self) => ({
  setTime(time) {
    self.time = time;
  }
})
);

const Bus = types
  .model({
    id: types.optional(types.string, ""),
    objectId: types.optional(types.string, ""),
    transportServiceId: types.optional(types.string, ""),
    transportServiceName: types.optional(types.string, ""),
    transportServiceThemeColor: types.optional(types.string, "#142169"),
    vehicleType: types.optional(types.string, "Van"),
    routeType: types.optional(types.string, "staff-service"),
    registrationNumber: types.optional(types.string, ""),
    title: types.optional(types.string, ""),
    description: types.optional(types.string, ""),
    stoppings: types.array(BusStopping),
    vehicleId: types.optional(types.string, ""),
    journeyStartLatitude: types.optional(types.string, ""),
    journeyStartLongitude: types.optional(types.string, ""),
    returnJourneyStartLatitude: types.optional(types.string, ""),
    returnJourneyStartLongitude: types.optional(types.string, ""),
  })
  .actions((self) => ({
    reset() {
      console.log("self::"+self);
      self.id = "";
      self.objectId = "";
      self.vehicleType = "";
      self.routeType = "";
      self.registrationNumber = "";
      self.title = "";
      self.description = "";
      self.stoppings= String[0];
      self.vehicleId = "";
      self.transportServiceId = "";
      self.transportServiceName = "";
      self.transportServiceThemeColor = "#142169";  
      self.transportServiceId = "";
      self.transportServiceName = "";
      self.transportServiceId = "";
      self.transportServiceName = "";
      self.journeyStartLatitude = "";
      self.journeyStartLongitude= "";
      self.returnJourneyStartLatitude= "";
      self.returnJourneyStartLongitude= "";
    },
    populate(bus) {
      self.id = bus.id;
      self.objectId = bus._id;
      self.registrationNumber = bus.registrationNumber;
      self.title = bus.title;
      self.description = bus.description;
      self.vehicleType = bus.vehicleType;
      self.routeType = bus.routeType;
      self.vehicleId = bus.vehicleId || "";
      self.transportServiceId = bus.transportServiceId;
      self.transportServiceName = bus.transportServiceName;
      self.transportServiceThemeColor = bus.transportServiceThemeColor;
      self.journeyStartLatitude = bus.journeyStartLatitude;
      self.journeyStartLongitude= bus.journeyStartLongitude;
      self.returnJourneyStartLatitude= bus.returnJourneyStartLatitude;
      self.returnJourneyStartLongitude= bus.returnJourneyStartLongitude;
    },
  }))
  .views((self) => ({
  })
);

// Where the service keeps its vehicles, picked on the map.
const ParkingLocation = types.model({
  id: types.optional(types.string, ""),
  location_name: types.optional(types.string, ""),
  latitude: types.optional(types.number, 0),
  longitude: types.optional(types.number, 0),
  isDefault: types.optional(types.boolean, false),   // the service's main parking place; at most one
});

const TransportService = types.model({
  id: types.optional(types.string, ""),
  name: types.optional(types.string, ""),
  address: types.optional(types.string, ""),
  officeNumber: types.optional(types.string, ""),
  themeColor: types.optional(types.string, "#142169"),
  drivers: types.array(Driver),
  owners: types.array(Owner),
  vehicles: types.array(Vehicle),
  preferredServiceAreas: types.array(ServiceArea),
  parkingLocations: types.array(ParkingLocation),
  countryCode: types.optional(types.string, "")
})
.actions((self) => ({
  populate(transportService) {
    self.name = transportService.name;
    self.id = transportService._id;
    self.address = transportService.address;
    self.officeNumber = transportService.officeNumber;
    self.themeColor = transportService.themeColor;
    self.drivers = transportService.drivers;
    self.owners = transportService.owners;
    self.vehicles = (transportService.vehicles || []).map((v) => ({
      ...v,
      regNumber: v.regNumber || v.regNo || "",
      serviceAreas: readServiceAreaList(v.serviceAreas),
      parkingLocationId: typeof v.parkingLocationId === "string" ? v.parkingLocationId : "",
    }));
    self.countryCode = transportService.countryCode;
    self.preferredServiceAreas = cast(readServiceAreaList(transportService.preferredServiceAreas));
    self.parkingLocations = cast((transportService.parkingLocations || [])
      .filter((l) => l && l.location_name && Number.isFinite(Number(l.latitude)) && Number.isFinite(Number(l.longitude)))
      .map((l) => ({ id: String(l.id || ""), location_name: String(l.location_name), latitude: Number(l.latitude), longitude: Number(l.longitude), isDefault: l.isDefault === true })));
    // At most one default: the first one marked.
    let seenDefault = false;
    self.parkingLocations.forEach((l) => { if (l.isDefault) { if (seenDefault) l.isDefault = false; seenDefault = true; } });
  },
  // False when that place is already in the list: the same name, or within about 100 m.
  addParkingLocation(locationName: string, latitude: number, longitude: number): boolean {
    const name = (locationName || "").trim();
    if (!name || self.parkingLocations.some((l) => isSameArea({ place: l.location_name, latitude: l.latitude, longitude: l.longitude }, name, latitude, longitude))) return false;
    // The first one added becomes the default.
    const isDefault = !self.parkingLocations.some((l) => l.isDefault);
    self.parkingLocations.push({ id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, location_name: name, latitude, longitude, isDefault });
    return true;
  },
  // Removing the default makes the first one left the default.
  removeParkingLocation(id: string) {
    const location = self.parkingLocations.find((l) => l.id === id);
    if (!location) return;
    const wasDefault = location.isDefault;
    self.parkingLocations.remove(location);
    if (wasDefault && self.parkingLocations.length) self.parkingLocations[0].isDefault = true;
    // Its vehicles move to the default.
    const fallback = self.parkingLocations.find((l) => l.isDefault)?.id || "";
    self.vehicles.forEach((v) => { if (v.parkingLocationId === id) v.parkingLocationId = fallback; });
  },
  setDefaultParkingLocation(id: string) {
    if (!self.parkingLocations.some((l) => l.id === id)) return;
    self.parkingLocations.forEach((l) => { l.isDefault = l.id === id; });
  },
  // False when that place is already in the list.
  addServiceArea(place: string, latitude: number, longitude: number): boolean {
    const name = (place || "").trim();
    if (!name || self.preferredServiceAreas.some((a) => isSameArea(a, name, latitude, longitude))) return false;
    self.preferredServiceAreas.push({ id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, place: name, latitude, longitude });
    return true;
  },
  removeServiceArea(id: string) {
    const area = self.preferredServiceAreas.find((a) => a.id === id);
    if (area) self.preferredServiceAreas.remove(area);
  },
  addTransportService(name, address, officeNumber, themeColor){
      self.name=name;
      self.address=address;
      self.officeNumber=officeNumber;
      self.themeColor=themeColor;
  },
  setId(id){
    self.id= id;
  },
  setName(name){
    self.name= name;
  },
  setCountryCode(countryCode){
    self.countryCode= countryCode;
  },
  setAddress(address){
    self.address= address;
  },
  setOfficeNumber(officeNumber){
    self.officeNumber=officeNumber;
  },
  setThemeColor(themeColor){
    self.themeColor=themeColor;
  },
  addDriver(name, mobileNumber){
    console.log("addDriver:::"+name+","+mobileNumber);
    self.drivers.push({
      name,
      mobileNumber
    })
  },
  findDriver(mobileNumber){
    const driver = self.drivers.find(p => p.mobileNumber === mobileNumber);
    return driver;
  },
  deleteDriver(mobileNumber){
    const driver = self.drivers.find(p => p.mobileNumber === mobileNumber);
    self.drivers.remove(driver);
  },
  updateDriver(name, mobileNumber){
    console.log("updateDriver:::"+mobileNumber);
    const driver = self.drivers.find(p => p.mobileNumber === mobileNumber);
    driver.mobileNumber=mobileNumber;
    driver.name=name;
  },
  addOwner(name, mobileNumber){
    self.owners.push({
      name,
      mobileNumber
    })
  },
  findOwner(mobileNumber){
    const owner = self.owners.find(p => p.mobileNumber === mobileNumber);
    return owner;
  },
  deleteOwner(mobileNumber){
    const owner = self.owners.find(p => p.mobileNumber === mobileNumber);
    self.owners.remove(owner);
  },
  updateOwner(name, mobileNumber){
    const owner = self.owners.find(p => p.mobileNumber === mobileNumber);
    owner.mobileNumber=mobileNumber;
    owner.name=name;
  },
  addVehicle(id, title, regNumber, vehicleType, noOfSeats){
    self.vehicles.push({
      id,
      title,
      regNumber,
      vehicleType,
      noOfSeats
    })
  },
  findVehicle(id){
    const vehicle = self.vehicles.find(p => p.id === id);
    return vehicle;
  },
  addVehiclePhoto(id, photo){
      const vehicle = self.vehicles.find(p => p.id === id);
      vehicle.photos.push(photo);
  },

  deleteVehiclePhoto(id, name){
    const vehicle = self.vehicles.find(p => p.id === id);
    const photo = vehicle.photos.find(p => p === name);
    vehicle.photos.remove(photo);
  },
  //vehicleType: types.optional(types.string, "Van"),
  //title: types.optional(types.string, ""),
  //regNumber: types.optional(types.string, ""),
  //noOfSeats: types.optional(types.string, ""),
  //photos: types.array(types.string),
  
  addVehicleDetails(details){
    self.vehicles.push({
      id: details.id,
      title: details.title,
      regNumber: details.regNumber,
      vehicleType: details.vehicleType,
      vehicleSeatLayoutId: details.vehicleSeatLayoutId || "",
      serviceAreas: (details.serviceAreas || []).map((a) => ({ ...a })),
      parkingLocationId: details.parkingLocationId || "",
    })
  },
  updateVehicleAt(index, details){
    const vehicle = self.vehicles[index];
    if(!vehicle) return;
    vehicle.title = details.title;
    vehicle.regNumber = details.regNumber;
    vehicle.vehicleType = details.vehicleType;
    vehicle.vehicleSeatLayoutId = details.vehicleSeatLayoutId || "";
    vehicle.serviceAreas.replace((details.serviceAreas || []).map((a) => ({ ...a })));
    vehicle.parkingLocationId = details.parkingLocationId || "";
  },
  deleteVehicleAt(index){
    if(index >= 0 && index < self.vehicles.length) self.vehicles.splice(index, 1);
  },
  setVehiclePhotosAt(index, photos){
    const vehicle = self.vehicles[index];
    if(vehicle) vehicle.photos.replace(photos || []);
  },
  deleteVehicle(title){
    const vehicle = self.vehicles.find(p => p.title === title);
    self.vehicles.remove(vehicle);
  },
  updateVehicle(title, regNumber){
    const vehicle = self.vehicles.find(p => p.title === title);
    vehicle.regNumber=regNumber;
  },
  reset(){
    self.id="";
    self.name="";
    self.address="";
    self.officeNumber="";
    self.drivers = Driver[0];
    self.owners = Owner[0];
    self.vehicles = Vehicle[0];
    self.preferredServiceAreas = cast([]);
    self.parkingLocations = cast([]);
  },
}))

const SearchContext = types.model({
  type: types.optional(types.string, ""),
  transportServiceName: types.optional(types.string, "Any"),
  from: types.optional(types.string, ""),
  to: types.optional(types.string, ""),
  routeTypeIndex: types.optional(types.string, "1"),
  close: types.optional(types.boolean, false),
})
.actions((self) => ({
  populate(searchContext) {
    self.type = searchContext.type;
    self.transportServiceName = searchContext.transportServiceName;
    self.from = searchContext.from;
    self.to = searchContext.to;

  },
  reset(){
    self.type = "Any";
    self.transportServiceName = "Any";
    self.from = "";
    self.to = "";
    self.routeTypeIndex="1"
  },
  setClose(close){
    self.close= close;
  },
  setType(type){
    self.type= type;
  },
  setRouteTypeIndex(index){
    self.routeTypeIndex= index;
  },
  setTransportServiceName(transportServiceName){
    self.transportServiceName= transportServiceName;
  },
  setFrom(from){
    self.from= from;
  },
  setTo(to){
    self.to=to;
  },

}))


const Busses = types.model({
  busses: types.array(Bus),
})
.actions((self) => ({
  addBus(id,objectId,transportServiceId,transportServiceName,transportServiceThemeColor,vehicleType,routeType,registrationNumber,title,description,stoppings,vehicleId,journeyStartLatitude,journeyStartLongitude,returnJourneyStartLatitude,returnJourneyStartLongitude){
    console.log("::"+title);
      self.busses.push({
      id,objectId,transportServiceId,transportServiceName,transportServiceThemeColor,vehicleType,routeType,registrationNumber,title,description,stoppings,vehicleId: vehicleId || "",journeyStartLatitude,journeyStartLongitude,returnJourneyStartLatitude,returnJourneyStartLongitude
    })
  },
  reset(){
    self.busses = Bus[0];
  }
}))


const Vehicles = types.model({
  vehicles: types.array(Vehicle),
})
.actions((self) => ({
  addVehicle(vehicle){
      self.vehicles.push(vehicle)
  },
  reset(){
    self.vehicles = Vehicle[0];
  }
}))




const Tours = types.model({
  tours: types.array(TourStore),
})
.actions((self) => ({
  
  addTour(id,objectId,title,stoppingsPlaces,noOfSeats,noOfDays,tags,photos,schedules){
    console.log("::"+title);
    const tour =  TourStore.create({
      "id":id,
      "objectId": objectId,
      "title": title,
      "noOfDays":noOfDays
     });

    // console.log(">>>"+journey);
    
     if(stoppingsPlaces != null){
				stoppingsPlaces.forEach((element,index)=> {
					tour.addStoppingPlace(element.place,Number(element.latitude),Number(element.longitude)) 
				});
		 }

     if(photos != null){
				photos.forEach((element,index)=> {
					// Skip empty paths, which would become a link to the server root.
					if (element && String(element).trim() !== "") {
						tour.addPhoto(BASE_URL + "/" + element)
					}
				});
		 }

     if(tags != null){
				tags.forEach((element,index)=> {
					//tour.addTag(element) 
				});
		 }
     
     
     console.log("## rBus ##");
     console.log(JSON.stringify(toJS(tour)));	
    
    self.tours.push(tour);
  
  },
  reset(){
    self.tours = TourStore[0];
  }
}))


const TourSchedules = types.model({
  tourSchedules: types.array(TourSchedule),
})
.actions((self) => ({
  
  // extra: the parts newer than this list of arguments, as the server sends them.
  addTourSchedule(id,tourId,vehicleSeatLayoutId,remarks,noOfDays,startDate,startTime,tags,price?,minimumSeats?,maximumSeats?,comfortClass?,status?,bookedSeats?,bookingStartTime?,bookingConfirmStartTime?,tourConfirmEndTime?,extra?: any){
   
    const tourSchedule =  TourSchedule.create({
      "id":id,
      "tourId": tourId,
      "vehicleSeatLayoutId": vehicleSeatLayoutId,
      "noOfDays":noOfDays,
      "remarks": remarks,
      "startDate": startDate,
      "startTime":startTime,
      "price": Number(price) || 0,
      "minimumSeats": Number(minimumSeats) || 0,
      "maximumSeats": Number(maximumSeats) || 0,
      "comfortClass": comfortClass || "",
      "status": status,   // normalised to a current status by the TourSchedule model
      "bookedSeats": Number(bookedSeats) || 0,
      "bookingStartTime": bookingStartTime || "",
      "bookingConfirmStartTime": bookingConfirmStartTime || "",
      "tourConfirmEndTime": tourConfirmEndTime || "",
      "cancelReason": typeof extra?.cancelReason === "string" ? extra.cancelReason : "",
      "cancelledTime": extra?.cancelledTime ? String(extra.cancelledTime) : "",
      "cancelledBy": typeof extra?.cancelledBy === "string" ? extra.cancelledBy : "",
      "assignedVehicle": extra?.assignedVehicle || null,
      "tourPlan": Array.isArray(extra?.tourPlan) ? extra.tourPlan : []
     });

     if(tags != null){
				tags.forEach((element,index)=> {
					 tourSchedule.addTag(element) 
				});
		 }

    
     
     
     console.log(JSON.stringify(toJS(tourSchedule)));	
    
    self.tourSchedules.push(tourSchedule);
  
  },
  // Edit Schedule saves one part at a time.
  updateTourScheduleFields(id, fields){
    const schedule = self.tourSchedules.find((s) => s.id === id);
    if(schedule){
      Object.assign(schedule, fields);
    }
  },
  setTourScheduleStatus(id, status){
    const schedule = self.tourSchedules.find((s) => s.id === id);
    if(schedule){
      schedule.setStatus(status);
    }
  },
  setTourScheduleBookedSeats(id, bookedSeats){
    const schedule = self.tourSchedules.find((s) => s.id === id);
    if(schedule){
      schedule.setBookedSeats(bookedSeats);
    }
  },
  removeTourSchedule(id){
    const index = self.tourSchedules.findIndex((s) => s.id === id);
    if(index >= 0){
      self.tourSchedules.splice(index, 1);
    }
  },
  reset(){
    self.tourSchedules = TourSchedule[0];
  }
}))



const RouteBuses = types.model({
  routeBuses: types.array(NewRouteVirtualBusStore),
})
.actions((self) => ({
  addRouteBus(objectId,title,routeNo,operator,transportAuthority,typeOfService,stoppingPlaces,distance,runningTime,journey,returnJourney){
    console.log("::"+title);
    const rBus =  NewRouteVirtualBusStore.create({
      "objectId": objectId,
      "title": title,
      "routeNo": routeNo,
      "operator": operator,
      "transportAuthority": transportAuthority,
      "typeOfService": typeOfService,
      //"stoppingPlaces": stoppingPlaces,
      "distance": distance,
      "runningTime": runningTime,
     });

     console.log(">>>"+journey);
    
     if(stoppingPlaces != null){
				stoppingPlaces.forEach((element,index)=> {
					rBus.addStoppingPlace(element.place,Number(element.latitude),Number(element.longitude))
          
				});
		 }
     
     /*
     if(journey?.timetables != null){
				journey.timetables.forEach((element,index)=> {
					rBus.journey.addTimetable( element.type,element.runningDays)
          element.turns?.forEach(turn => {
            rBus.journey.timetables[index].addTurn( turn.onboardStartTime,turn.startTime,turn.runningNo,turn.stoppings,turn.registrationNo,turn.licenseNo);
          });
       
				});
		 }

     if(returnJourney?.timetables != null){
				returnJourney.timetables.forEach((element,index)=> {
					rBus.returnJourney.addTimetable( element.type,element.runningDays)
          element.turns?.forEach(turn => {
            rBus.returnJourney.timetables[index].addTurn( turn.onboardStartTime,turn.startTime,turn.runningNo,turn.stoppings,turn.registrationNo,turn.licenseNo);
          });
       
				});
		 }
     */
     console.log("## rBus ##");
    console.log(JSON.stringify(toJS(rBus)));	
    
    self.routeBuses.push(rBus);
    /*
    self.routeBuses.push({
      objectId,title,routeNo,operator,transportAuthority,typeOfService,stoppingPlaces,distance,runningTime
    })
    */
  },
  reset(){
    self.routeBuses = NewRouteVirtualBusStore[0];
  }
}))


const VehcleSeatLayouts = types.model({
  vehcleSeatLayouts: types.array(VehcleSeatLayout),
})
.actions((self) => ({
  addVehcleSeatLayout(vehcleSeatLayout){
    self.vehcleSeatLayouts.push(vehcleSeatLayout);
  },
  reset(){
    self.vehcleSeatLayouts = VehcleSeatLayout[0];
  }
}))



const defaultBus = NewBusStore.create({
  title: "Title"
})

const AppStore = types.model("App", {
  user: types.optional(User, {
    name: ""
  }),
  searchContext: types.optional(SearchContext, {
    type: ""
  }),
  bus: types.optional(NewBusStore, {
    title: ""
  }),
  routeBus: types.optional(NewRouteVirtualBusStore, {
    title: ""
  }),
  vehcleSeatLayout: types.optional(VehcleSeatLayout, {
    title: ""
  }),
  tour: types.optional(TourStore, {
    title: ""
  }),
  tourSchedule: types.optional(TourSchedule, {
    
  }),
  stopping: types.optional(StoppingStore, {
    title: ""
  }),
  transportService: types.optional(TransportService, {
    name: ""
  }),
  wipPassenger: types.optional(Passenger, {
    name: ""
  }),
  wipDriver: types.optional(Driver, {
    name: ""
  }),
  vehicle: types.optional(Vehicle, {
    title: ""
  }),
  journeyPassengers: types.array(Passenger),
  
  busses: types.optional(Busses, {
  }),
  vehicles: types.optional(Vehicles, {
  }),

  tours: types.optional(Tours, {
  }),
  tourSchedules: types.optional(TourSchedules, {
  }),
  routeBuses: types.optional(RouteBuses, {
  }),
  vehicleSeatLayouts: types.optional(VehcleSeatLayouts, {
  }),
  //routeBusTimetable: types.optional(Timetable,{
  //})
  routeBusTimetable: types.optional(Timetable, {
    runningDays: ""
  }),
  routeBusSchedule: types.optional(Schedule, {
    fromDate: "",
    toDate: ""
  }),
  tourSchedule: types.optional(TourSchedule, {
    startDate: "",
    startTime: ""
  }),
  
});

export default AppStore;