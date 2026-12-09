import { remove } from "mobx";
import { types } from "mobx-state-tree";
import { cast } from "mobx-state-tree"


/*
id: String,
   routeNumber: String, //Eg: Colombo - Kandy 01
   title: String,
   stoppings: [String],
   vehicleType: String, // Luxury, Semi-Luxury, Normal,
   timetableType: String,
   distance: String,
   runningTime: String,
   timetableType: String,  //whether it is everyday, odd-even etc
   everyDayTimetable: Timetable,
   oddDayTimetable: Timetable,
   evenDayTimetable: Timetable,
   selectedDayTimetables: [Timetable],
   selectedDateTimetables: [Timetable],   // 2
   countryCode: String,

   journey: [Journey],
    returnJourney: [Journey],
    runningDays: [String],
    validUntil: Date


    const Journey = new Schema({ 
    start: String,
    end: String,
    transportServiceType: String,  //SLTB, PVT
    roadType: String,  // ExpressWay, Normal
    depot: String,
    ntcNumber: String,
    busRunningNumber: String,
    busRegistrationNumber: String,
    stoppings: [Stopping]
});

   */
const Stopping = types.model({
  place: types.optional(types.string, ""),
  latitude: types.optional(types.number, 0.0),
  longitude: types.optional(types.number, 0.0),
  duration: types.string 
})
.actions((self) => ({
  
})
);

const StoppingTime = types.model({
  place: types.optional(types.string, ""),
  plusDays: types.optional(types.number, 0),
  time: types.string 
})
.actions((self) => ({
  setTime(time) {
    self.time = time;
  },
  setPlusDays(plusDays) {
    self.plusDays = plusDays;
  }
})
);

const StoppingPlace = types.model({
  place: types.optional(types.string, ""),
  latitude: types.optional(types.number, 0.0),
  longitude: types.optional(types.number, 0.0),
})
.actions((self) => ({
  setPlace(place,latitude,longitude) {
    self.place = place;
    self.latitude = latitude;
    self.longitude = longitude;
  }
})
);

/*

const Stopping = new Schema({ 
    place: String,
    location: String,
	  latitude: String,
	  longitude: String,
    time: String
});

//Eg: Colombo - Trincomalee have 2 busses assgned the same time 
// today - From colombo 
// tomorrow - From trinco
const AssignedBus = new Schema({ 
    ntcNumber: String, // Optional: 12400 
    busRegNo: String.  // NE-1234
});


const Turn = new Schema({ 
    onboardStartTime: String, // 4.45AM
    startTime: String,  // 5.00AM
    runningNo: String,  // Optional: Makumbura-Galle M1, SLTB
    assignedBuses: [AssignedBus],  
    busRegNo: String,  
    stoppings: [Stopping],
});


const Timetable = new Schema({ 
    type: String, // Odd Days, Even Days, SelectedDays, Everyday, Weekdays, Weekends
    turns: [Turn],
    selectedRunningDays: [String]
});

*/

const EitherBus = types.model({
  regNo: types.string,
  licenseNo: types.string,
  date: types.optional(types.string, ""),
})
.actions((self) => ({
  
  reset(){
    
  },
  setRegNo(regNo){
    self.regNo = regNo;
  },
  setLicenseNo(licenseNo){
    self.licenseNo = licenseNo;
  },
  setDate(date){
    self.date = date;
  },
}))


const Turn = types.model({
  onboardStartTime: types.string,
  startTime: types.string,
  runningNo: types.string,
  stoppingTimes: types.array(StoppingTime),
  registrationNo: types.string,
  licenseNo: types.string,
  eitherBuses: types.array(EitherBus),

  //onboardStartTime,startTime,runningNo,registrationNo,licenseNo,stoppings
})
.actions((self) => ({
  
  reset(){
    
  },
  addStoppingTime(place,days,time){
    self.stoppingTimes.push({place,days,time})
  },
  updateStoppingTime(place,days,time){
    var stoppingTime = self.stoppingTimes.find(s => s.place === place);
    stoppingTime?.setTime(time);
    stoppingTime?.setPlusDays(days);
  },
  getStoppingTimeByPlace(place){
    return self.stoppingTimes.find(s => s.place === place);
  },
  deleteStoppingTimeByPlace(place){
    var stoppingTime = self.stoppingTimes.find(s => s.place === place);
    self.stoppingTimes.remove(stoppingTime);
  },
  updateOnboardStartTime(time){
    self.onboardStartTime=time;
  },
  setRunningNo(runningNo){
    self.runningNo=runningNo;
  },
  setStartTime(startTime){
    self.startTime=startTime;
  },
  setRegistrationNo(registrationNo){
    self.registrationNo=registrationNo;
  },
   setLicenseNo(licenseNo){
    self.licenseNo=licenseNo;
  },
   addEitherBus(regNo,licenseNo,date){
      self.eitherBuses.push({regNo,licenseNo,date})
    },
    addEitherBusAtIndex(regNo,licenseNo,date,index){
      self.eitherBuses.splice(index, 0, {regNo,licenseNo,date});
    },
    deleteAEitherBusByIndex(index){
     // console.log("deleteAllowedBusByIndex:"+index);
      self.eitherBuses.remove(self.eitherBuses[index]);
    },
    updateAEitherBusByIndex(regNo,licenseNo,date,index){
      const eitherBus = self.eitherBuses[index];
     // console.log("####"+stopping.latitude+","+stopping.longitude);
     eitherBus.setRegNo(regNo);
     eitherBus.setLicenseNo(licenseNo);
     eitherBus.setDate(date);
    }
    
  
}))



export const Timetable = types.model({
  type: types.optional(types.string, ""),
  turns: types.array(Turn),
  dates: types.array(types.string),
  runningDays: types.optional(types.string, "")
})

.actions((self) => ({
  
  reset(){
    self.type = "";
    self.runningDays = "";
    self.turns=Turn[0];
  },
  addTurn(onboardStartTime,startTime,runningNo,stoppings,registrationNo,licenseNo,eitherBuses){
    console.log("Add turns");
    self.turns.push({onboardStartTime,startTime,runningNo,stoppings,registrationNo,licenseNo,eitherBuses})
  },
  addDate(index,date){
    console.log("index:"+index+" date:"+date);
   // if(index==-1){
   //   self.dates.push(date)
   // }else{
      self.dates.splice(index+1, 0, date)
   // }
  },
  setTimetableType(timetableType){
    self.type = timetableType;
  },
  setRunningDays(runningDays){
    self.runningDays = runningDays;
  },
  deleteDateByIndex(index){
     var date = self.dates[index];
     console.log("deleting date:"+date);
     self.dates.remove(date);
  },
  addDateAfterIndex(index, date){
    self.dates.splice(index, 0, date)
  },
  editTurnAtIndex(index,date){
    self.dates[index]=date;
  },
}))

export const Schedule = types.model({
  fromDate: types.optional(types.string, ""),
  toDate: types.optional(types.string, ""),
  timetables: types.array(Timetable)
})

.actions((self) => ({
  
  reset(){
    self.fromDate = "";
    self.toDate = "";
    self.timetables=Timetable[0];
  },
  setFromDate(fromDate){
    self.fromDate = fromDate;
  },
  setToDate(toDate){
    self.toDate = toDate;
  },
  addTimetable(type,runningDays){
    console.log("addTimetable"+type);
    self.timetables.push({type,runningDays});
  },
  deleteTimetable(index){
    self.timetables.remove(self.timetables[index]);
  },
  addTurn(onboardStartTime,startTime,runningNo,stoppings){
    var timetable = self.timetables.pop();
    timetable?.addTurn(onboardStartTime,startTime,runningNo,stoppings)
  },
  deleteTurnByIndex(timetableIndex, index){
     var timetable = self.timetables[timetableIndex];
     var turn = timetable.turns[index];
     timetable.turns.remove(turn);
  },

  addTurnAfterIndex(timetableIndex,previousTurnIndex,onboardStartTime,startTime,runningNo,stoppingTimes,registrationNo,licenseNo){
    console.log("previousTurnIndex:"+previousTurnIndex+" startTime:"+startTime);
    var timetable = self.timetables[timetableIndex];
    //const turn = timetable.turns.find(s => s.startTime === previousStartTime);
   // console.log("## turn startTime:"+turn?.startTime);
   // var index = timetable.turns.findIndex(turn);
    
    console.log("## index:"+previousTurnIndex);
    console.log(previousTurnIndex+1+"0"+onboardStartTime+":"+startTime+":"+runningNo+":"+stoppingTimes);
    timetable.turns.splice(previousTurnIndex+1, 0, {
        onboardStartTime,startTime,runningNo,stoppingTimes,registrationNo,licenseNo
    })
  },
  editTurnAtIndex(timetableIndex,turnIndex,startTime){
    console.log("timetableIndex:"+timetableIndex+" turnIndex:"+turnIndex+" startTime:"+startTime);
    var timetable = self.timetables[timetableIndex];
    //const turn = timetable.turns.find(s => s.startTime === previousStartTime);
   // console.log("## turn startTime:"+turn?.startTime);
   // var index = timetable.turns.findIndex(turn);
    var turn = timetable.turns[turnIndex];
    turn.setStartTime(startTime);
  },
}))

const Route = types.model({
  stoppings: types.array(Stopping),
  schedules: types.array(Schedule),
})
.actions((self) => ({
  
  reset(){  
    self.stoppings= Stopping[0];
    self.schedules= Schedule[0];
  },

  addSchedule(fromDate,toDate){
      self.schedules.push({
       fromDate,toDate
      })
  },
  
  addStopping(place,latitude, longitude,duration){
      console.log("storing:"+place+","+latitude);
      self.stoppings.push({
        place,
        latitude,
        longitude,
        duration,
      })
  },
  updateStopping(oldLatitude, oldLongitude,place,latitude, longitude,duration){
      const oldStopping = self.stoppings.find(s => s.latitude === oldLatitude && s.longitude === oldLongitude);
      oldStopping.latitude = latitude;
      oldStopping.longitude = longitude;
      oldStopping.place = place;
      oldStopping.duration = duration;
  },
  deleteStopping(stopping){
      self.stoppings.remove(stopping);
  },
  deleteStoppingById(latitude, longitude){
    const stopping = self.stoppings.find(s => s.latitude === latitude && s.longitude === longitude);
    console.log("####"+stopping.latitude+","+stopping.longitude);
    self.stoppings.remove(stopping);
  },
  updateStoppingAtIndex(index,place,latitude, longitude,duration){
    const stopping = self.stoppings[index];
    if(!stopping) return;
    stopping.place = place;
    stopping.latitude = latitude;
    stopping.longitude = longitude;
    stopping.duration = duration;
  },
  deleteStoppingAtIndex(index){
    if(index >= 0 && index < self.stoppings.length) self.stoppings.splice(index, 1);
  },
  addStoppingAtIndex(place,latitude, longitude,index,duration){
    self.stoppings.splice(index, 0, {
      place,
      latitude,
      longitude,
      duration,
    });
  },
  deleteScheduleByIndex(index){
    self.schedules.remove(self.schedules[index]);
  },

}))



const RotationBus = types.model({
  regNo: types.string,
  licenseNo: types.string,
  startEnd: types.string
})
.actions((self) => ({
  
  reset(){
    
  },
  setRegNo(regNo){
    self.regNo = regNo;
  },
  setLicenseNo(licenseNo){
    self.licenseNo = licenseNo;
  },
  setStartEnd(startEnd){
    self.startEnd = startEnd;
  }
}))

const BusAssign = types.model({
  regNo: types.optional(types.string, ""),
  runningNo: types.optional(types.string, ""),
})
.actions((self) => ({
  
  reset(){
  },
  
  setRegNo(regNo){
    self.regNo = regNo;
  },
  setRunningNo(runningNo){
    self.runningNo = runningNo;
  }
  
}))


const RotationPlan = types.model({
  fromDate: types.optional(types.string, ""),
  toDate: types.optional(types.string, ""),
  busAssigns: types.array(BusAssign)
})
.actions((self) => ({
  
  reset(){
    self.fromDate = "";
    self.toDate = "";
    self.busAssigns=BusAssign[0];
  },
  setFromDate(fromDate){
    self.fromDate = fromDate;
  },
  setToDate(toDate){
    self.toDate = toDate;
  },
  addBusAssgin(regNo, runningNo) {
    console.log("Adding busAssign:"+runningNo);
    self.busAssigns.push({
        regNo,
        runningNo
      })
  },
  deleteAssignBusByIndex(index) {
     self.busAssigns.remove(self.busAssigns[index]);
  },

  
  
}))

const NewRouteVirtualBusStore = types
  .model({
    objectId: types.optional(types.string, ""),
    title: types.optional(types.string, ""),  // Colombo to Kandy
    routeNo: types.optional(types.string, ""),   // 636 Kandy matale (via Wattegama)
    operator: types.optional(types.string, "Private"),   // PrivateSLTB, Combined
    transportAuthority: types.optional(types.string, "NTC"),   // NTC, CP-TSA, SP-RPSA
    typeOfService: types.optional(types.string, "Super Luxury"),   // Normal, Luxury, Super Luxury
    stoppingPlaces: types.array(StoppingPlace),
    rotationBuses: types.array(RotationBus),
    rotationPlans: types.array(RotationPlan),
    runningTime: types.optional(types.string, ""),
    distance: types.optional(types.string, ""),
    journey: types.optional(Route, {
      schedules: []
    }),
    returnJourney: types.optional(Route, {
      schedules: []
    }),
    
  })
  .actions((self) => ({
    reset() {
      console.log("self::"+self);
      self.objectId = "";
      self.title = "";
      self.routeNo = "";
      self.operator = "";
      self.distance = "";
      self.runningTime = "";
      self.transportAuthority = "";
      self.typeOfService = "";
      self.stoppingPlaces.clear();
      self.rotationBuses.clear();
      self.journey.reset();
      self.returnJourney.reset();
    },
    populate(bus) {
      self.objectId = bus._id;
      self.title = bus.title;
      self.routeNo = bus.routeNo;
      self.operator = bus.operator;
      self.transportAuthority = bus.transportAuthority;
      self.typeOfService = bus.typeOfService;
      self.routeNo = bus.routeNo;
      self.distance = bus.distance;
      self.runningTime = bus.runningTime;
      console.log(">>"+bus.journey);
      console.log(JSON.stringify(bus.journey[0]));	
      
      
       //self.journey = bus.journey[0];
      // self.returnJourney = bus.returnJourney[0];
       //self.stoppingPlaces = bus.stoppingPlaces[0];
    },
    setTitle(title) {
      self.title = title;
    },
    setRouteNo(routeNo) {
      self.routeNo = routeNo;
    },
    setDistance(distance) {
      self.distance = distance;
    },
    setRunningTime(runningTime) {
      self.runningTime = runningTime;
    },
    setObjectId(objectId) {
      self.objectId = objectId;
    },
    setOperator(operator) {
      self.operator = operator;
    },
    setTransportAuthority(transportAuthority) {
      self.transportAuthority = transportAuthority;
    },
    setTypeOfService(typeOfService) {
      self.typeOfService = typeOfService;
    },
    getAllRunningNos(){
      var runningNos=[];
      self.journey.schedules?.forEach(schedule => {
        schedule.timetables?.forEach(timetable => {
          timetable.turns?.forEach(turn => {
            if(turn?.runningNo){
              if(turn.runningNo!="SLTB")
                runningNos.push(turn.runningNo);
            }
          });
        });
      });
      self.returnJourney.schedules?.forEach(schedule => {
        schedule.timetables?.forEach(timetable => {
          timetable.turns?.forEach(turn => {
            if(turn?.runningNo){
              if(turn.runningNo!="SLTB")
                runningNos.push(turn.runningNo);
            }
          });
        });
      });
      const uniqueNumbers = [...new Set(runningNos)];
      uniqueNumbers.sort((a, b) => a - b);
      return uniqueNumbers;
    },
    getRouteBusEnds(){
      var ends=[];
      ends.push(self.journey.stoppings[0].place);
      ends.push(self.returnJourney.stoppings[0].place);
      return ends;
    }, 
    addStoppingPlace(place,latitude,longitude){
      console.log("addStoppingPlace"+place+latitude+longitude);
      self.stoppingPlaces.push({
        place,
        latitude,
        longitude
      })
    },
    addStoppingPlaceAtIndex(place,latitude,longitude,index){
      console.log("addStoppingPlaceAtIndex"+place+latitude+longitude);
      self.stoppingPlaces.splice(index, 0, {place,latitude,longitude});
    },
    getIndex(stoppingPlace){
      return self.stoppingPlaces.findIndex(q => q === stoppingPlace);
    },
    getStopping(index){
      return self.stoppingPlaces[index];
    },
    deleteStoppingPlaceByIndex(index){
      //const s = self.stoppings.find(s => s === stopping);
      self.stoppingPlaces.remove(self.stoppingPlaces[index]);
    },
    deleteStoppingPlaceByPlace(place){
       const stoppingPlace = self.stoppingPlaces.find(p => p.place === place);
       self.stoppingPlaces.remove(stoppingPlace);
    },
    addJourneyTimetable(type,runningDays){
      console.log("addTimetable::"+type);
     // self.journey.timetables.push({type,runningDays,turns});
      self.journey.addTimetable(type,runningDays);
      console.log("end addTimetable"+self.journey.timetables.length);
    },
    deleteJourneyTimetable(index){
      self.journey.timetables.remove(self.journey.timetables[index]);
    },
    addJourneySchedule(fromDate,toDate){
      self.journey.addSchedule(fromDate,toDate);
    },
    addReturnJourneySchedule(fromDate,toDate){
      self.returnJourney.addSchedule(fromDate,toDate);
    },
    addReturnJourneyTimetable(type,runningDays){
      console.log("addTimetable::"+type);
     // self.journey.timetables.push({type,runningDays,turns});
      self.returnJourney.addTimetable(type,runningDays);
      console.log("end addTimetable"+self.returnJourney.timetables.length);
    },
    deleteReturnJourneyTimetable(index){
      self.returnJourney.timetables.remove(self.returnJourney.timetables[index]);
    },
    addRotationBus(regNo,licenseNo,startEnd){
      self.rotationBuses.push({regNo,licenseNo,startEnd})
    },
    addRotationBusAtIndex(regNo,licenseNo,startEnd,index){
      self.rotationBuses.splice(index, 0, {regNo,licenseNo,startEnd});
    },
    deleteRotationBusByIndex(index){
      self.rotationBuses.remove(self.rotationBuses[index]);
    },
    updateRotationBusByIndex(regNo,licenseNo,startEnd,index){
      const rotationBuses = self.rotationBuses[index];
     // console.log("####"+stopping.latitude+","+stopping.longitude);
     rotationBuses.setRegNo(regNo);
     rotationBuses.setLicenseNo(licenseNo);
     rotationBuses.setStartEnd(startEnd);
    },
    addRotationPlan(fromDate,toDate){
      self.rotationPlans.push({
       fromDate,toDate
      })
    },
    deleteRotationPlanByIndex(index){
        self.rotationPlans.remove(self.rotationPlans[index]);
    }
  }))
  .views((self) => ({
    
  })
);

export default NewRouteVirtualBusStore;