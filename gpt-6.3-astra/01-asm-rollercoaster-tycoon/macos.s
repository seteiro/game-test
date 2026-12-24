.include "shared.s"
// AppKit via the native ARM64 message ABI. NSRect is a homogeneous group
// of four doubles, passed and returned in d0-d3 independently of x0-x7.
.const
NSAppName: .asciz "NSApplication"
winName: .asciz "NSWindow"
viewName: .asciz "NSView"
strName: .asciz "NSString"
ctxName: .asciz "NSGraphicsContext"
viewClassName: .asciz "CedarPixelView"
drawType: .asciz "v@:{CGRect={CGPoint=dd}{CGSize=dd}}"
winTitle: .asciz "Cedar Bay  /  RCT-ARM64"
shared: .asciz "sharedApplication"
policy: .asciz "setActivationPolicy:"
finish: .asciz "finishLaunching"
alloc: .asciz "alloc"
initWindow: .asciz "initWithContentRect:styleMask:backing:defer:"
releaseOpt: .asciz "setReleasedWhenClosed:"
setTitle: .asciz "setTitle:"
nsstr: .asciz "stringWithUTF8String:"
center: .asciz "center"
aspect: .asciz "setContentAspectRatio:"
setMin: .asciz "setContentMinSize:"
draw: .asciz "drawRect:"
initView: .asciz "initWithFrame:"
content: .asciz "setContentView:"
show: .asciz "makeKeyAndOrderFront:"
activate: .asciz "activateIgnoringOtherApps:"
event: .asciz "nextEventMatchingMask:untilDate:inMode:dequeue:"
etype: .asciz "type"
keycode: .asciz "keyCode"
flags: .asciz "modifierFlags"
location: .asciz "locationInWindow"
cursor: .asciz "mouseLocationOutsideOfEventStream"
forward: .asciz "sendEvent:"
visible: .asciz "isVisible"
mini: .asciz "isMiniaturized"
bounds: .asciz "bounds"
redraw: .asciz "setNeedsDisplay:"
display: .asciz "displayIfNeeded"
cacheRep: .asciz "bitmapImageRepForCachingDisplayInRect:"
cacheView: .asciz "cacheDisplayInRect:toBitmapImageRep:"
current: .asciz "currentContext"
context: .asciz "CGContext"
close: .asciz "close"
smokeLog: .asciz "NSWindow frames %d | drawRect %d | AudioQueue started %d | buffers %d\n"
.zerofill __DATA,__bss,bitmap,8,3
.zerofill __DATA,__bss,drawCount,4,2
.text
.p2align 2
.macro cls name
 adrL x0,\name
 bl _objc_getClass
.endm
.macro sel name
 adrL x0,\name
 bl _sel_registerName
 mov x1,x0
.endm
.macro msg obj,name
 sel \name
 mov x0,\obj
 bl _objc_msgSend
.endm
.macro dimensions
 fmov d0,xzr
 fmov d1,xzr
 mov w8,#960
 scvtf d2,w8
 mov w8,#600
 scvtf d3,w8
.endm
.globl app
app:
 save
 bl _objc_autoreleasePoolPush
 mov x25,x0
 cls NSAppName
 mov x19,x0
 msg x19,shared
 mov x19,x0
 sel policy
 mov x0,x19
 // Smoke mode uses NSApplicationActivationPolicyAccessory. The window
 // stays unordered and AppKit draws its view into a private backing store.
 ldr w2,[x28,#SMOKE]
 bl _objc_msgSend
 msg x19,finish
 cls winName
 mov x20,x0
 msg x20,alloc
 mov x20,x0
 sel initWindow
 mov x0,x20
 mov x2,#15
 mov x3,#2
 mov x4,#0
 dimensions
 bl _objc_msgSend
 mov x20,x0
 sel releaseOpt
 mov x0,x20
 mov x2,#0
 bl _objc_msgSend
 cls strName
 mov x21,x0
 sel nsstr
 mov x0,x21
 adrL x2,winTitle
 bl _objc_msgSend
 mov x21,x0
 sel setTitle
 mov x0,x20
 mov x2,x21
 bl _objc_msgSend
 sel aspect
 mov x0,x20
 fmov d0,#8.0
 fmov d1,#5.0
 bl _objc_msgSend
 sel setMin
 mov x0,x20
 mov w8,#640
 scvtf d0,w8
 mov w8,#400
 scvtf d1,w8
 bl _objc_msgSend
 msg x20,center
 cls viewName
 adrL x1,viewClassName
 mov x2,#0
 bl _objc_allocateClassPair
 mov x21,x0
 sel draw
 mov x0,x21
 adrL x2,paint
 adrL x3,drawType
 bl _class_addMethod
 mov x0,x21
 bl _objc_registerClassPair
 msg x21,alloc
 mov x21,x0
 sel initView
 mov x0,x21
 dimensions
 bl _objc_msgSend
 mov x21,x0
 sel content
 mov x0,x20
 mov x2,x21
 bl _objc_msgSend
 adrp x0,_kCGColorSpaceSRGB@GOTPAGE
 ldr x0,[x0,_kCGColorSpaceSRGB@GOTPAGEOFF]
 ldr x0,[x0]
 bl _CGColorSpaceCreateWithName
 mov x23,x0
 mov x0,x27
 mov x1,#960
 mov x2,#600
 mov x3,#8
 mov x4,#3840
 mov x5,x23
 mov x6,#0x2002
 bl _CGBitmapContextCreate
 adrL x1,bitmap
 str x0,[x1]
 mov x0,x23
 bl _CGColorSpaceRelease
 bl render
 ldr w0,[x28,#SMOKE]
 cbnz w0,Lbackground
 sel show
 mov x0,x20
 mov x2,#0
 bl _objc_msgSend
 sel activate
 mov x0,x19
 mov x2,#1
 bl _objc_msgSend
Lbackground:
 bl audio_start
 mov w0,#8
 bl _clock_gettime_nsec_np
 mov x22,x0
Lframe:
 bl _objc_autoreleasePoolPush
 mov x24,x0
 ldr w0,[x28,#SMOKE]
 cbnz w0,Loffscreen
Levents:
 sel event
 mov x0,x19
 mov x2,#-1
 mov x3,#0
 adrp x4,_NSDefaultRunLoopMode@GOTPAGE
 ldr x4,[x4,_NSDefaultRunLoopMode@GOTPAGEOFF]
 ldr x4,[x4]
 mov x5,#1
 bl _objc_msgSend
 cbz x0,Lupdate
 mov x23,x0
 msg x23,etype
 cmp w0,#10
 b.ne 1f
 msg x23,flags
 tbz w0,#20,2f
 msg x23,keycode
 cmp w0,#12
 b.ne Lpass
 setv ENDAPP,1
 b Lupdate
2:
 msg x23,keycode
 bl key
 b Levents
1:
 cmp w0,#1
 b.ne Lpass
 msg x23,location
 mov x0,x21
 bl localPoint
 ldr w0,[x28,#PY]
 cmp w0,#600
 b.hs Lpass
 ldr w0,[x28,#PX]
 cmp w0,#960
 b.hs Lpass
 bl click
 b Levents
Lpass:
 sel forward
 mov x0,x19
 mov x2,x23
 bl _objc_msgSend
 b Levents
Lupdate:
 ldr w0,[x28,#ENDAPP]
 cbnz w0,Lfinish
 msg x20,visible
 cbnz w0,3f
 msg x20,mini
 cbz w0,Lfinish
 mov x0,x24
 bl _objc_autoreleasePoolPop
 mov w0,#50000
 bl _usleep
 b Lframe
3:
 msg x20,cursor
 mov x0,x21
 bl localPoint
Loffscreen:
 bl tick
 bl render
 ldr w0,[x28,#SMOKE]
 cbz w0,Ldisplay
 // This path does not dequeue events, read the pointer or order a window.
 // Use AppKit's cache API to exercise drawRect without an on-screen surface.
 ldr w0,[x28,#FRAME]
 tst w0,#31
 b.ne Ldrain
 sel cacheRep
 mov x0,x21
 dimensions
 bl _objc_msgSend
 mov x26,x0
 sel cacheView
 mov x0,x21
 mov x2,x26
 dimensions
 bl _objc_msgSend
 b Ldrain
Ldisplay:
 sel redraw
 mov x0,x21
 mov x2,#1
 bl _objc_msgSend
 msg x21,display
Ldrain:
 mov x0,x24
 bl _objc_autoreleasePoolPop
 ldr w0,[x28,#FRAME]
 add w0,w0,#1
 str w0,[x28,#FRAME]
 ldr w1,[x28,#SMOKE]
 cbz w1,Lpace
 cmp w0,#180
 b.hs Lshutdown
Lpace:
 mov w6,#0x502a
 movk w6,#0xfe,lsl #16
 add x22,x22,x6
 mov w0,#8
 bl _clock_gettime_nsec_np
 subs x1,x22,x0
 b.le Llate
 mov x2,#1000
 udiv x0,x1,x2
 bl _usleep
 b Lframe
Llate:
 neg x1,x1
 cmp x1,#0x800,lsl #12
 csel x22,x0,x22,gt
 b Lframe
Lfinish:
 mov x0,x24
 bl _objc_autoreleasePoolPop
Lshutdown:
 bl audio_stop
 msg x20,close
 mov x0,x25
 bl _objc_autoreleasePoolPop
 ldr w0,[x28,#SMOKE]
 cbz w0,2f
 sub sp,sp,#32
 ldr w0,[x28,#FRAME]
 str x0,[sp]
 adrL x1,drawCount
 ldr w0,[x1]
 str x0,[sp,#8]
 ldr w0,[x28,#SOUNDOK]
 str x0,[sp,#16]
 bl audio_buffers
 str x0,[sp,#24]
 adrL x0,smokeLog
 bl _printf
 ldp x0,x1,[sp]
 ldp x2,x3,[sp,#16]
 add sp,sp,#32
 cmp w0,#180
 b.lo 1f
 cbz w1,1f
 cbz w2,1f
 cmp w3,#3
 b.hi 2f
1:
 mov w0,#1
 restore
2:
 mov w0,#0
 restore

localPoint:
 save
 mov x19,x0
 sub sp,sp,#16
 stp d0,d1,[sp]
 msg x19,bounds
 ldp d0,d1,[sp]
 add sp,sp,#16
 fdiv d0,d0,d2
 fdiv d1,d1,d3
 fmov d4,#1.0
 fsub d1,d4,d1
 mov w6,#960
 scvtf d4,w6
 mov w6,#600
 scvtf d5,w6
 fmul d0,d0,d4
 fmul d1,d1,d5
 fcvtms w0,d0
 fcvtms w1,d1
 bl point
 restore

paint:
 save
 mov x19,x0
 cls ctxName
 mov x20,x0
 msg x20,current
 mov x20,x0
 msg x20,context
 mov x20,x0
 mov x1,#1
 bl _CGContextSetInterpolationQuality
 adrL x0,bitmap
 ldr x0,[x0]
 cbz x0,1f
 bl _CGBitmapContextCreateImage
 mov x21,x0
 msg x19,bounds
 mov x0,x20
 mov x1,x21
 bl _CGContextDrawImage
 mov x0,x21
 bl _CGImageRelease
 adrL x0,drawCount
 ldr w1,[x0]
 add w1,w1,#1
 str w1,[x0]
1: restore
