import './InfoDisplayCard.css'

function InfoDisplayCard({date, time, title, description, onEdit, onDelete}) {
    return(
        <div className='trip-item'>
            <div className = "trip-time">
              <h3>{date}</h3>
              <h3>{time}</h3>
            </div>
            <div className = "trip-event">
              <div className = "trip-text">
                <h2>{title}</h2>
                <p>{description}</p>
              </div>
              {onEdit && <button onClick={onEdit}>Edit</button>}
              {onDelete && <button onClick={onDelete}>Delete</button>}
            </div>
        </div>
    );
}

function TransportInfoDisplayCard({transport, onEdit, onDelete}){
  return(
    <InfoDisplayCard
      date = {transport.depart_date?.slice(0, 10)}
      time = {transport.depart_time}
      title = {`${transport.type}: ${transport.depart_location} -> ${transport.arrive_location}`}
      description = {`ID: ${transport.confirmation}`}
      onEdit = {onEdit}
      onDelete = {onDelete}
    />
  );
}

function AccomodationInfoDisplayCard1({accomodation, onEdit, onDelete}){
  return(
    <InfoDisplayCard
      date = {accomodation.check_in?.slice(0, 10)}
      title = {`Check In: ${accomodation.name}`}
      description = {`at ${accomodation.city}`}
      onEdit = {onEdit}
      onDelete = {onDelete}
    />
  );
}

function AccomodationInfoDisplayCard2({accomodation, onEdit, onDelete}){
  return(
    <InfoDisplayCard
      date = {accomodation.check_out?.slice(0, 10)}
      title = {`Check Out: ${accomodation.name}`}
      description = {`at ${accomodation.city}`}
      onEdit = {onEdit}
      onDelete = {onDelete}
    />
  );
}

function ActivityInfoDisplayCard({activity, onEdit, onDelete}){
  return(
    <InfoDisplayCard
      date = {activity.date?.slice(0, 10)}
      time = {activity.start_time}
      title = {activity.name}
      description = {`at ${activity.location}`}
      onEdit = {onEdit}
      onDelete = {onDelete}
    />
  );
}


export {InfoDisplayCard, TransportInfoDisplayCard, ActivityInfoDisplayCard, AccomodationInfoDisplayCard1, AccomodationInfoDisplayCard2}