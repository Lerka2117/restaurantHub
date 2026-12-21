package by.restauranthub;

import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.MissingServletRequestParameterException;

final class ApiFailure extends RuntimeException {
    private static final long serialVersionUID = 1L;
    private final int status;

    ApiFailure(int status, String message) {
        super(message);
        this.status = status;
    }

    int status() {
        return status;
    }
}

@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler(ApiFailure.class)
    ResponseEntity<Map<String, String>> failure(ApiFailure error) {
        return reply(error.status(), error.getMessage());
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class,
        MethodArgumentTypeMismatchException.class, MissingRequestHeaderException.class,
        MissingServletRequestParameterException.class})
    ResponseEntity<Map<String, String>> malformed(Exception error) {
        return reply(400, "Проверьте обязательные поля, формат и диапазон значений");
    }

    private ResponseEntity<Map<String, String>> reply(int status, String message) {
        return ResponseEntity.status(status).body(Map.of("code", Integer.toString(status), "message", message));
    }
}
