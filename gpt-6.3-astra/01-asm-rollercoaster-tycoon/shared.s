// Shared ABI. x28 points to simulation state and x27 to BGRA pixels.
// x18 belongs to Darwin. x19,x20 form a local sprite origin.
.set TICK,0
.set RUN,4
.set MUTE,8
.set MODE,12
.set CASH,16
.set PRICE,20
.set RATE,24
.set TOOL,28
.set MX,32
.set MY,36
.set COUNT,40
.set CLOSED,44
.set TX,48
.set TY,52
.set TH,56
.set TD,60
.set POS,64          // float, eight samples per cell
.set VEL,68          // float, metres per second
.set SPEED,72
.set FORCE,76        // tenths of g
.set PEAK,80
.set MAXG,84
.set MAXH,88
.set EXC,92
.set INTEN,96
.set NAUSEA,100
.set AIR,104         // crash clock
.set FX,108
.set FY,112
.set DX,116
.set DY,120
.set STOP,124
.set QUEUE,128
.set COIN,132
.set SX,136
.set SY,140
.set SEATS,144
.set SFX,148
.set CHAIN,152
.set NOTICE,156
.set SEED,160
.set SPIN,164
.set PREVG,168
.set LAPS,172
.set HOVER,176
.set DIRTY,180
.set MAXLAT,184
.set SOUNDOK,188
.set PY,192
.set PX,196
.set FRAME,200
.set SMOKE,204
.set ENDAPP,208
.set STARTD,212
.set VERTICAL,216
.set OCX,220
.set OCY,224
.set ZOOM,228
.set FACING,232
.set PRESENT,236
.set ANGLE,240
.set PANX,244
.set PANY,248
.set SIGNAL,252       // 0 = closed, 1 = test, 2 = open
.set SECOND,256       // station block control
.set CARID,260
.set POS2,264
.set VEL2,268
.set STOP2,272
.set SEATS2,276
.set SPEED2,280
.set CHAIN2,284
.set FORCE2,288
.set LAPS2,292
.set HEIGHTM,296
.set NEWS,300
.set SCROLL,304
.set MONTH,308
.set YEAR,312
.set DAY,316
.set RELEASE,320
.set PARTY,324
.set AMBIENCE,328
.set RIDERS,332
.set SOLD,336
.set NEXTTRAIN,340
.set RISING,344
.set HEIGHT2,348
.set GATE,352
.set SERVED,356
.set W,960
.set H,600
.set OX,480
.set OY,64
.set GRID,24
.set CAP,256
.set PEOPLE,50

.macro adrL reg,name
 adrp \reg, \name@PAGE
 add \reg, \reg, \name@PAGEOFF
.endm
.macro save
 stp x29,x30,[sp,#-80]!
 mov x29,sp
 stp x19,x20,[sp,#16]
 stp x21,x22,[sp,#32]
 stp x23,x24,[sp,#48]
 stp x25,x26,[sp,#64]
.endm
.macro restore
 ldp x25,x26,[sp,#64]
 ldp x23,x24,[sp,#48]
 ldp x21,x22,[sp,#32]
 ldp x19,x20,[sp,#16]
 ldp x29,x30,[sp],#80
 ret
.endm
.macro enter
 stp x29,x30,[sp,#-16]!
 mov x29,sp
.endm
.macro leave
 ldp x29,x30,[sp],#16
 ret
.endm
.macro setv slot,val
 mov w8,#(\val)
 str w8,[x28,#\slot]
.endm
.macro color reg,hex
 movz \reg,#((\hex)&65535)
 movk \reg,#(0xff00|((\hex)>>16)),lsl #16
.endm
.macro offset dst,src,off
 .if (\off)<0
 sub \dst,\src,#(-(\off))
 .else
 add \dst,\src,#(\off)
 .endif
.endm
.macro at xx,yy
 offset w0,w19,\xx
 offset w1,w20,\yy
.endm
.macro box xx,yy,ww,hh,cc
 at \xx,\yy
 mov w2,#(\ww)
 mov w3,#(\hh)
 color w4,\cc
 bl rect
.endm
.macro stripe xx,yy,ww,hh,reg
 at \xx,\yy
 mov w2,#(\ww)
 mov w3,#(\hh)
 mov w4,\reg
 bl rect
.endm
.macro wire xx,yy,xx2,yy2,cc
 at \xx,\yy
 offset w2,w19,\xx2
 offset w3,w20,\yy2
 color w4,\cc
 bl line
.endm
.macro oval xx,yy,rx,ry,cc
 at \xx,\yy
 mov w2,#(\rx)
 mov w3,#(\ry)
 color w4,\cc
 bl ellipse
.endm
.macro label xx,yy,txt,cc,sz=1
 at \xx,\yy
 adrL x2,\txt
 color w3,\cc
 mov w4,#\sz
 bl print
.endm
.macro num xx,yy,slot,cc,sz=1,dec=0
 at \xx,\yy
 ldr w2,[x28,#\slot]
 color w3,\cc
 mov w4,#\sz
 mov w5,#\dec
 bl number
.endm
.macro view xx,yy
 mov w19,#(\xx)
 mov w20,#(\yy)
.endm
// Quarter turns about (10,10). w13-w17 are temporary in map macros.
.macro rotatePair dx,dy,gx,gy,angle
 mov w13,#20
 sub w14,w13,\gx
 sub w15,w13,\gy
 tst \angle,#1
 csel w16,\gx,w15,eq
 csel w17,\gy,\gx,eq
 sub w14,w13,w16
 sub w15,w13,w17
 tst \angle,#2
 csel \dx,w16,w14,eq
 csel \dy,w17,w15,eq
.endm
.macro flatproject dstx,dsty,gx,gy
 sub \dstx,\gx,\gy
 add \dsty,\gx,\gy
 add \dstx,\dstx,\dstx,lsl #1
 add \dsty,\dsty,\dsty,lsl #1
 lsl \dstx,\dstx,#3
 lsl \dsty,\dsty,#2
 add \dstx,\dstx,#OX
 add \dsty,\dsty,#OY
 ldp w13,w14,[x28,#PANX]
 add \dstx,\dstx,w13
 add \dsty,\dsty,w14
.endm
.macro project dstx,dsty,gx,gy
 ldr w12,[x28,#ANGLE]
 rotatePair w16,w17,\gx,\gy,w12
 flatproject \dstx,\dsty,w16,w17
.endm
.macro ground dsty,gx,gy
 mov w13,#24
 madd w13,\gy,w13,\gx
 adrL x14,levels
 ldr w13,[x14,x13,lsl #2]
 sub \dsty,\dsty,w13
.endm
