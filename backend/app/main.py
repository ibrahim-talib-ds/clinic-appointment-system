from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.routers import patients,doctors,appointments

app=FastAPI(title=settings.app_name,version="0.1.0",description="Clinic appointment scheduling API")
app.add_middleware(CORSMiddleware,allow_origins=settings.cors_origin_list,allow_credentials=True,allow_methods=["*"],allow_headers=["*"])
app.include_router(patients.router,prefix=settings.api_v1_prefix)
app.include_router(doctors.router,prefix=settings.api_v1_prefix)
app.include_router(appointments.router,prefix=settings.api_v1_prefix)

@app.get("/health",tags=["Health"])
def health(): return {"status":"ok","service":settings.app_name}

@app.get("/",tags=["Root"])
def root(): return {"message":"Clinic Appointment Scheduling API","docs":"/docs"}
